package AutoOffer.ai.rag;

import AutoOffer.ai.gateway.ModelRouter;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.namedparam.SqlParameterSource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

@Service
@Slf4j
public class MarkdownKbIngestionService {

    private static final Pattern HEADING_PATTERN = Pattern.compile("(?m)^(#{1,3})\\s+(.+?)\\s*$");
    private static final int DEFAULT_MAX_CHUNK_CHARS = 1200;
    private static final int DEFAULT_OVERLAP_CHARS = 150;
    private static final int EXPECTED_VECTOR_DIM = 1536;

    private final NamedParameterJdbcTemplate jdbc;
    private final ModelRouter modelRouter;

    @Value("${app.ai.kb.ingest-on-startup:true}")
    private boolean ingestOnStartup;

    @Value("${app.ai.kb.max-chunk-chars:1200}")
    private int maxChunkChars = DEFAULT_MAX_CHUNK_CHARS;

    @Value("${app.ai.kb.overlap-chars:150}")
    private int overlapChars = DEFAULT_OVERLAP_CHARS;

    @Value("${app.ai.kb.external-dir:}")
    private String externalDir = "";

    public MarkdownKbIngestionService(NamedParameterJdbcTemplate jdbc) {
        this(jdbc, null);
    }

    @Autowired
    public MarkdownKbIngestionService(
            NamedParameterJdbcTemplate jdbc,
            ObjectProvider<ModelRouter> modelRouterProvider) {
        this.jdbc = jdbc;
        this.modelRouter = modelRouterProvider != null ? modelRouterProvider.getIfAvailable() : null;
    }

    public record MarkdownChunk(int chunkIndex, String heading, String content, int tokenEstimate) {}

    public record IngestionSummary(int filesScanned, int documentsUpdated, int chunksWritten) {}

    @EventListener(ApplicationReadyEvent.class)
    public void onApplicationReady() {
        if (!ingestOnStartup) {
            return;
        }
        try {
            IngestionSummary summary = ingestAll();
            log.info("Markdown KB startup ingestion finished: files={}, updated={}, chunks={}",
                    summary.filesScanned(), summary.documentsUpdated(), summary.chunksWritten());
        } catch (Exception ex) {
            log.error("Markdown KB startup ingestion failed", ex);
        }
    }

    @Transactional
    public IngestionSummary ingestAll() {
        int scanned = 0;
        int updated = 0;
        int chunksWritten = 0;

        for (SourceDoc doc : loadClasspathMarkdownDocs()) {
            scanned++;
            int written = upsertDocument(doc.sourcePath(), doc.fileName(), doc.markdown());
            if (written > 0) {
                updated++;
                chunksWritten += written;
            }
        }

        if (externalDir != null && !externalDir.isBlank()) {
            for (SourceDoc doc : loadExternalMarkdownDocs(Path.of(externalDir.trim()))) {
                scanned++;
                int written = upsertDocument(doc.sourcePath(), doc.fileName(), doc.markdown());
                if (written > 0) {
                    updated++;
                    chunksWritten += written;
                }
            }
        }

        return new IngestionSummary(scanned, updated, chunksWritten);
    }

    @Transactional
    public int upsertDocument(String sourcePath, String fileName, String rawMarkdown) {
        String normalized = normalizeLineEndings(rawMarkdown);
        if (normalized.isBlank()) {
            return 0;
        }

        String sha256 = sha256Hex(normalized);
        List<String> existingHashes = jdbc.queryForList(
                "SELECT content_sha256 FROM autooffer.ai_kb_documents WHERE source_path = :path",
                new MapSqlParameterSource("path", sourcePath),
                String.class
        );
        if (!existingHashes.isEmpty() && sha256.equals(existingHashes.get(0))) {
            return 0;
        }

        List<MarkdownChunk> chunks = chunkMarkdown(normalized, maxChunkChars, overlapChars);
        if (chunks.isEmpty()) {
            return 0;
        }

        String title = extractDocumentTitle(normalized, fileName);
        String category = inferCategory(fileName, sourcePath);

        UUID documentId = jdbc.queryForObject("""
                INSERT INTO autooffer.ai_kb_documents (source_path, title, category, content_sha256, chunk_count)
                VALUES (:sourcePath, :title, :category, :sha256, :chunkCount)
                ON CONFLICT (source_path) DO UPDATE SET
                    title = EXCLUDED.title,
                    category = EXCLUDED.category,
                    content_sha256 = EXCLUDED.content_sha256,
                    chunk_count = EXCLUDED.chunk_count,
                    is_active = true
                RETURNING id
                """,
                new MapSqlParameterSource()
                        .addValue("sourcePath", sourcePath)
                        .addValue("title", title)
                        .addValue("category", category)
                        .addValue("sha256", sha256)
                        .addValue("chunkCount", chunks.size()),
                UUID.class
        );

        jdbc.update(
                "DELETE FROM autooffer.ai_kb_chunks WHERE document_id = CAST(:docId AS uuid)",
                new MapSqlParameterSource("docId", documentId)
        );

        SqlParameterSource[] batch = chunks.stream()
                .map(c -> new MapSqlParameterSource()
                        .addValue("docId", documentId)
                        .addValue("idx", c.chunkIndex())
                        .addValue("heading", c.heading())
                        .addValue("content", c.content())
                        .addValue("embedding", computeVectorLiteral(c.heading() + "\n" + c.content()))
                        .addValue("tokens", c.tokenEstimate()))
                .toArray(SqlParameterSource[]::new);

        jdbc.batchUpdate("""
                INSERT INTO autooffer.ai_kb_chunks (document_id, chunk_index, heading, content, embedding, token_estimate)
                VALUES (CAST(:docId AS uuid), :idx, :heading, :content, CAST(CAST(:embedding AS text) AS public.vector), :tokens)
                """, batch);

        return chunks.size();
    }

    public List<MarkdownChunk> chunkMarkdown(String markdown, int maxChars, int overlap) {
        String normalized = normalizeLineEndings(markdown).trim();
        if (normalized.isEmpty()) {
            return List.of();
        }
        int safeMax = Math.max(200, maxChars);
        int safeOverlap = Math.max(0, Math.min(overlap, safeMax / 2));

        List<Section> sections = splitByHeadings(normalized);
        List<MarkdownChunk> result = new ArrayList<>();
        int index = 0;

        for (Section section : sections) {
            if (section.body().isBlank()) {
                continue;
            }
            for (String slice : splitLongText(section.body(), safeMax, safeOverlap)) {
                String clean = slice.trim();
                if (!clean.isEmpty()) {
                    int tokens = Math.max(1, (int) Math.ceil(clean.length() / 4.0));
                    result.add(new MarkdownChunk(index++, section.heading(), clean, tokens));
                }
            }
        }
        return result;
    }

    private List<Section> splitByHeadings(String markdown) {
        Matcher matcher = HEADING_PATTERN.matcher(markdown);
        List<Section> sections = new ArrayList<>();
        String currentHeading = "Overview";
        int cursor = 0;

        while (matcher.find()) {
            if (matcher.start() > cursor) {
                String preceding = markdown.substring(cursor, matcher.start()).trim();
                if (!preceding.isEmpty()) {
                    sections.add(new Section(currentHeading, preceding));
                }
            }
            currentHeading = matcher.group(2).trim();
            cursor = matcher.end();
        }

        if (cursor < markdown.length()) {
            String tail = markdown.substring(cursor).trim();
            if (!tail.isEmpty()) {
                sections.add(new Section(currentHeading, tail));
            }
        }

        if (sections.isEmpty() && !markdown.isBlank()) {
            sections.add(new Section(currentHeading, markdown));
        }
        return sections;
    }

    private List<String> splitLongText(String text, int maxChars, int overlap) {
        if (text.length() <= maxChars) {
            return List.of(text);
        }
        List<String> slices = new ArrayList<>();
        int start = 0;
        while (start < text.length()) {
            int end = Math.min(text.length(), start + maxChars);
            if (end < text.length()) {
                int breakPos = findNaturalBreak(text, start, end);
                if (breakPos > start + (maxChars / 3)) {
                    end = breakPos;
                }
            }
            slices.add(text.substring(start, end));
            if (end >= text.length()) {
                break;
            }
            start = Math.max(start + 1, end - overlap);
        }
        return slices;
    }

    private static int findNaturalBreak(String text, int minPos, int maxPos) {
        int para = text.lastIndexOf("\n\n", maxPos);
        if (para > minPos) {
            return para;
        }
        int newline = text.lastIndexOf('\n', maxPos);
        if (newline > minPos) {
            return newline;
        }
        int space = text.lastIndexOf(' ', maxPos);
        return space > minPos ? space : maxPos;
    }

    private List<SourceDoc> loadClasspathMarkdownDocs() {
        List<SourceDoc> docs = new ArrayList<>();
        PathMatchingResourcePatternResolver resolver = new PathMatchingResourcePatternResolver();
        try {
            Resource[] resources = resolver.getResources("classpath*:ai/kb/*.md");
            for (Resource r : resources) {
                String name = r.getFilename();
                if (name == null || "README.md".equalsIgnoreCase(name)) {
                    continue;
                }
                String content = new String(r.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
                docs.add(new SourceDoc("classpath:ai/kb/" + name, name, content));
            }
            docs.sort(Comparator.comparing(SourceDoc::sourcePath));
        } catch (IOException ex) {
            log.warn("Could not scan classpath:ai/kb/*.md", ex);
        }
        return docs;
    }

    private List<SourceDoc> loadExternalMarkdownDocs(Path rootDir) {
        if (!Files.isDirectory(rootDir)) {
            log.warn("Configured app.ai.kb.external-dir does not exist: {}", rootDir);
            return List.of();
        }
        List<SourceDoc> docs = new ArrayList<>();
        try (Stream<Path> walk = Files.walk(rootDir)) {
            List<Path> mdFiles = walk
                    .filter(Files::isRegularFile)
                    .filter(p -> p.getFileName().toString().toLowerCase(Locale.ROOT).endsWith(".md"))
                    .filter(p -> !"readme.md".equalsIgnoreCase(p.getFileName().toString()))
                    .sorted()
                    .toList();
            for (Path p : mdFiles) {
                String rel = rootDir.relativize(p).toString().replace('\\', '/');
                String content = Files.readString(p, StandardCharsets.UTF_8);
                docs.add(new SourceDoc("file:" + rel, p.getFileName().toString(), content));
            }
        } catch (IOException ex) {
            log.warn("Failed reading external Markdown KB directory {}", rootDir, ex);
        }
        return docs;
    }

    private static String extractDocumentTitle(String markdown, String fallbackFileName) {
        Matcher m = HEADING_PATTERN.matcher(markdown);
        if (m.find()) {
            String h = m.group(2).trim();
            return h.length() > 255 ? h.substring(0, 255) : h;
        }
        String base = fallbackFileName != null ? fallbackFileName.replaceFirst("(?i)\\.md$", "") : "Untitled Document";
        return base.length() > 255 ? base.substring(0, 255) : base;
    }

    private static String inferCategory(String fileName, String sourcePath) {
        String key = (fileName + " " + sourcePath).toLowerCase(Locale.ROOT);
        if (key.contains("selector") || key.contains("dom")) {
            return "selectors";
        }
        if (key.contains("letter")) {
            return "cover_letter";
        }
        if (key.contains("ats") || key.contains("resume") || key.contains("cv")) {
            return "ats_cv";
        }
        if (key.contains("match")) {
            return "matching";
        }
        if (key.contains("market") || key.contains("salary")) {
            return "market";
        }
        return "general";
    }

    private static String normalizeLineEndings(String text) {
        return text == null ? "" : text.replace("\r\n", "\n").replace('\r', '\n').trim();
    }

    private static String sha256Hex(String content) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(content.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException("SHA-256 failure", ex);
        }
    }

    private String computeVectorLiteral(String text) {
        if (modelRouter == null || text == null || text.isBlank()) {
            return null;
        }
        try {
            List<Double> vec = modelRouter.embed(text);
            if (vec == null || vec.size() != EXPECTED_VECTOR_DIM) {
                return null;
            }
            return "[" + vec.stream()
                    .map(d -> String.format(Locale.ROOT, "%.6f", d))
                    .collect(Collectors.joining(",")) + "]";
        } catch (RuntimeException ex) {
            log.debug("Skipping pgvector embedding during KB ingestion: {}", ex.getMessage());
            return null;
        }
    }

    private record Section(String heading, String body) {}

    private record SourceDoc(String sourcePath, String fileName, String markdown) {}
}
