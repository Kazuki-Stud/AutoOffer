package AutoOffer.ai.rag;

import AutoOffer.ai.gateway.ModelRouter;
import AutoOffer.configuration.CacheNames;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class RagSearchService {

    private final NamedParameterJdbcTemplate jdbc;
    private final ModelRouter modelRouter;
    private final CacheManager cacheManager;

    public record RagChunkHit(
            UUID documentId,
            String sourcePath,
            String title,
            String category,
            String heading,
            String content,
            double score
    ) {}

    public record BenchmarkCase(String query, String category, Set<String> expectedSourceSubstrings) {}

    public record RagEvaluationMetrics(int queryCount, int k, double precisionAtK, double recallAtK) {}

    @Transactional(readOnly = true)
    public List<RagChunkHit> search(String query, String category, int topK) {
        if (query == null || query.isBlank()) {
            return List.of();
        }
        int safeK = Math.max(1, Math.min(topK, 10));
        List<Double> embedding = getOrComputeEmbedding(query);

        if (!embedding.isEmpty()) {
            List<RagChunkHit> vectorHits = searchByVector(embedding, category, safeK);
            if (!vectorHits.isEmpty()) {
                return vectorHits;
            }
        }
        return searchByFullText(query, category, safeK);
    }

    public RagEvaluationMetrics evaluateRetrieval(List<BenchmarkCase> cases, int k) {
        if (cases == null || cases.isEmpty()) {
            return new RagEvaluationMetrics(0, k, 0.0, 0.0);
        }
        double precisionSum = 0.0;
        double recallSum = 0.0;
        int safeK = Math.max(1, k);

        for (BenchmarkCase bc : cases) {
            List<RagChunkHit> hits = search(bc.query(), bc.category(), safeK);
            Set<String> matchedExpectations = hits.stream()
                    .flatMap(hit -> bc.expectedSourceSubstrings().stream()
                            .filter(exp -> hit.sourcePath().toLowerCase(Locale.ROOT)
                                    .contains(exp.toLowerCase(Locale.ROOT))))
                    .collect(Collectors.toSet());
            long relevantHits = hits.stream()
                    .filter(hit -> bc.expectedSourceSubstrings().stream()
                            .anyMatch(exp -> hit.sourcePath().toLowerCase(Locale.ROOT)
                                    .contains(exp.toLowerCase(Locale.ROOT))))
                    .count();

            double precision = hits.isEmpty() ? 0.0 : (double) relevantHits / hits.size();
            double recall = bc.expectedSourceSubstrings().isEmpty()
                    ? 1.0
                    : (double) matchedExpectations.size() / bc.expectedSourceSubstrings().size();
            precisionSum += precision;
            recallSum += recall;
        }

        return new RagEvaluationMetrics(
                cases.size(),
                safeK,
                precisionSum / cases.size(),
                recallSum / cases.size()
        );
    }

    @SuppressWarnings("unchecked")
    private List<Double> getOrComputeEmbedding(String query) {
        String key = query.trim().toLowerCase(Locale.ROOT);
        Cache cache = cacheManager != null ? cacheManager.getCache(CacheNames.AI_EMBEDDINGS) : null;
        if (cache != null) {
            List<Double> cached = cache.get(key, List.class);
            if (cached != null) {
                return cached;
            }
        }
        try {
            List<Double> vec = modelRouter.embed(query);
            if (cache != null && !vec.isEmpty()) {
                cache.put(key, vec);
            }
            return vec;
        } catch (RuntimeException ex) {
            log.debug("Embedding skipped, falling back to full-text RAG search: {}", ex.getMessage());
            return List.of();
        }
    }

    private List<RagChunkHit> searchByVector(List<Double> embedding, String category, int topK) {
        String vecLiteral = "[" + embedding.stream()
                .map(d -> String.format(Locale.ROOT, "%.6f", d))
                .collect(Collectors.joining(",")) + "]";
        try {
            return jdbc.query("""
                    SELECT d.id AS document_id, d.source_path, d.title, d.category,
                           c.heading, c.content,
                           (1.0 - (c.embedding <=> CAST(:vec AS public.vector))) AS score
                      FROM autooffer.ai_kb_chunks c
                      JOIN autooffer.ai_kb_documents d ON d.id = c.document_id
                     WHERE d.is_active = true
                       AND c.embedding IS NOT NULL
                       AND (CAST(:category AS varchar) IS NULL OR d.category = CAST(:category AS varchar))
                     ORDER BY c.embedding <=> CAST(:vec AS public.vector)
                     LIMIT :topK
                    """,
                    new MapSqlParameterSource()
                            .addValue("vec", vecLiteral)
                            .addValue("category", blankToNull(category))
                            .addValue("topK", topK),
                    (rs, n) -> new RagChunkHit(
                            rs.getObject("document_id", UUID.class),
                            rs.getString("source_path"),
                            rs.getString("title"),
                            rs.getString("category"),
                            rs.getString("heading"),
                            rs.getString("content"),
                            rs.getDouble("score")
                    ));
        } catch (RuntimeException ex) {
            log.debug("Vector query fallback to text search: {}", ex.getMessage());
            return List.of();
        }
    }

    private List<RagChunkHit> searchByFullText(String query, String category, int topK) {
        String orQuery = buildOrTsQuery(query);
        List<RagChunkHit> ranked = jdbc.query("""
                SELECT d.id AS document_id, d.source_path, d.title, d.category,
                       c.heading, c.content,
                       ts_rank_cd(c.tsv, to_tsquery('simple', :tsq)) AS score
                  FROM autooffer.ai_kb_chunks c
                  JOIN autooffer.ai_kb_documents d ON d.id = c.document_id
                 WHERE d.is_active = true
                   AND (CAST(:category AS varchar) IS NULL OR d.category = CAST(:category AS varchar))
                   AND c.tsv @@ to_tsquery('simple', :tsq)
                 ORDER BY score DESC, c.chunk_index ASC
                 LIMIT :topK
                """,
                new MapSqlParameterSource()
                        .addValue("tsq", orQuery)
                        .addValue("category", blankToNull(category))
                        .addValue("topK", topK),
                (rs, n) -> new RagChunkHit(
                        rs.getObject("document_id", UUID.class),
                        rs.getString("source_path"),
                        rs.getString("title"),
                        rs.getString("category"),
                        rs.getString("heading"),
                        rs.getString("content"),
                        rs.getDouble("score")
                ));
        if (!ranked.isEmpty()) {
            return ranked;
        }
        return jdbc.query("""
                SELECT d.id AS document_id, d.source_path, d.title, d.category,
                       c.heading, c.content, 0.1 AS score
                  FROM autooffer.ai_kb_chunks c
                  JOIN autooffer.ai_kb_documents d ON d.id = c.document_id
                 WHERE d.is_active = true
                   AND (CAST(:category AS varchar) IS NULL OR d.category = CAST(:category AS varchar))
                 ORDER BY d.updated_at DESC, c.chunk_index ASC
                 LIMIT :topK
                """,
                new MapSqlParameterSource()
                        .addValue("category", blankToNull(category))
                        .addValue("topK", topK),
                (rs, n) -> new RagChunkHit(
                        rs.getObject("document_id", UUID.class),
                        rs.getString("source_path"),
                        rs.getString("title"),
                        rs.getString("category"),
                        rs.getString("heading"),
                        rs.getString("content"),
                        rs.getDouble("score")
                ));
    }

    private static String buildOrTsQuery(String raw) {
        String cleaned = raw.replaceAll("[^\\p{L}\\p{N}\\s]", " ").trim();
        String joined = java.util.Arrays.stream(cleaned.split("\\s+"))
                .filter(tok -> tok.length() >= 2)
                .limit(12)
                .collect(Collectors.joining(" | "));
        return joined.isBlank() ? "resume | selector" : joined;
    }

    private static String blankToNull(String s) {
        return (s == null || s.isBlank()) ? null : s.trim();
    }
}
