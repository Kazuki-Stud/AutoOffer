package AutoOffer;

import AutoOffer.ai.gateway.ModelRouter;
import AutoOffer.ai.rag.MarkdownKbIngestionService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.namedparam.SqlParameterSource;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class MarkdownKbIngestionServiceTest {

    @Test
    void chunkMarkdown_splitsByHeadingsAndSubdividesLargeSections() {
        NamedParameterJdbcTemplate jdbc = mock(NamedParameterJdbcTemplate.class);
        MarkdownKbIngestionService service = new MarkdownKbIngestionService(jdbc);

        String longParagraph = "PostgreSQL indexing and query tuning. ".repeat(35);
        String md = """
                # Title

                Intro text.

                ## Section One
                %s

                ### Subsection Two
                Selector guidance with data-testid.
                """.formatted(longParagraph);

        var chunks = service.chunkMarkdown(md, 300, 50);
        assertThat(chunks).hasSizeGreaterThanOrEqualTo(4);
        assertThat(chunks.get(0).heading()).isEqualTo("Title");
        assertThat(chunks.get(0).content()).contains("Intro text.");
        assertThat(chunks).anyMatch(c -> "Section One".equals(c.heading()));
        assertThat(chunks).anyMatch(c -> "Subsection Two".equals(c.heading()));
        assertThat(chunks).allSatisfy(c -> {
            assertThat(c.content().length()).isLessThanOrEqualTo(300);
            assertThat(c.tokenEstimate()).isGreaterThan(0);
        });
    }

    @Test
    void ingestAll_loadsExternalMarkdownAndSkipsUnchangedDocuments(@TempDir Path tempDir) throws Exception {
        Files.writeString(tempDir.resolve("README.md"), "# Ignored Readme");
        Files.writeString(tempDir.resolve("custom-selector-guide.md"), "# Selector Guide\n\nUse stable attributes.");

        NamedParameterJdbcTemplate jdbc = mock(NamedParameterJdbcTemplate.class);
        UUID docId = UUID.randomUUID();

        when(jdbc.queryForList(contains("SELECT content_sha256"), any(MapSqlParameterSource.class), eq(String.class)))
                .thenReturn(List.of());
        when(jdbc.queryForObject(contains("INSERT INTO autooffer.ai_kb_documents"), any(MapSqlParameterSource.class), eq(UUID.class)))
                .thenReturn(docId);

        MarkdownKbIngestionService service = new MarkdownKbIngestionService(jdbc);
        ReflectionTestUtils.setField(service, "ingestOnStartup", false);
        ReflectionTestUtils.setField(service, "externalDir", tempDir.toString());

        service.onApplicationReady();
        verify(jdbc, never()).queryForObject(anyString(), any(MapSqlParameterSource.class), eq(UUID.class));

        var summary = service.ingestAll();
        assertThat(summary.filesScanned()).isGreaterThanOrEqualTo(5);
        assertThat(summary.documentsUpdated()).isEqualTo(summary.filesScanned());
        assertThat(summary.chunksWritten()).isGreaterThanOrEqualTo(5);

        ArgumentCaptor<MapSqlParameterSource> docParams = ArgumentCaptor.forClass(MapSqlParameterSource.class);
        verify(jdbc, org.mockito.Mockito.atLeastOnce())
                .queryForObject(contains("INSERT INTO autooffer.ai_kb_documents"), docParams.capture(), eq(UUID.class));
        assertThat(docParams.getAllValues())
                .anySatisfy(p -> {
                    assertThat(p.getValue("sourcePath")).isEqualTo("file:custom-selector-guide.md");
                    assertThat(p.getValue("category")).isEqualTo("selectors");
                });

        verify(jdbc, org.mockito.Mockito.atLeastOnce())
                .batchUpdate(contains("INSERT INTO autooffer.ai_kb_chunks"), any(SqlParameterSource[].class));
    }

    @Test
    void upsertDocument_skipsWhenSha256MatchesAndIgnoresBlankContent() {
        NamedParameterJdbcTemplate jdbc = mock(NamedParameterJdbcTemplate.class);
        MarkdownKbIngestionService service = new MarkdownKbIngestionService(jdbc);

        assertThat(service.upsertDocument("classpath:ai/kb/empty.md", "empty.md", "   \n  ")).isZero();
        assertThat(service.chunkMarkdown("   ", 500, 50)).isEmpty();

        String content = "# CV Tips\n\nKeep bullets concise.";
        String existingSha = computeSha256(content);
        when(jdbc.queryForList(contains("SELECT content_sha256"), any(MapSqlParameterSource.class), eq(String.class)))
                .thenReturn(List.of(existingSha));

        assertThat(service.upsertDocument("classpath:ai/kb/cv.md", "cv.md", content)).isZero();
        verify(jdbc, never()).batchUpdate(anyString(), any(SqlParameterSource[].class));
    }

    @Test
    void upsertDocument_populatesPgvectorEmbeddingWhen1536DimVectorReturned() {
        NamedParameterJdbcTemplate jdbc = mock(NamedParameterJdbcTemplate.class);
        ModelRouter router = mock(ModelRouter.class);
        when(router.embed(anyString())).thenReturn(Collections.nCopies(1536, 0.01));

        @SuppressWarnings("unchecked")
        ObjectProvider<ModelRouter> routerProvider = mock(ObjectProvider.class);
        when(routerProvider.getIfAvailable()).thenReturn(router);

        when(jdbc.queryForList(contains("SELECT content_sha256"), any(MapSqlParameterSource.class), eq(String.class)))
                .thenReturn(List.of());
        when(jdbc.queryForObject(contains("INSERT INTO autooffer.ai_kb_documents"), any(MapSqlParameterSource.class), eq(UUID.class)))
                .thenReturn(UUID.randomUUID());

        MarkdownKbIngestionService service = new MarkdownKbIngestionService(jdbc, routerProvider);
        int written = service.upsertDocument("classpath:ai/kb/vec.md", "vec.md", "# Vector Doc\n\nIndexed semantic content.");
        assertThat(written).isEqualTo(1);

        ArgumentCaptor<SqlParameterSource[]> batchCaptor = ArgumentCaptor.forClass(SqlParameterSource[].class);
        verify(jdbc).batchUpdate(contains("INSERT INTO autooffer.ai_kb_chunks"), batchCaptor.capture());
        String vecLiteral = String.valueOf(batchCaptor.getValue()[0].getValue("embedding"));
        assertThat(vecLiteral).startsWith("[0.010000,").endsWith("]");
    }

    private static String computeSha256(String s) {
        try {
            var md = java.security.MessageDigest.getInstance("SHA-256");
            return java.util.HexFormat.of().formatHex(md.digest(s.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }
}
