package AutoOffer.ai.tools;

import AutoOffer.ai.rag.RagSearchService;
import AutoOffer.etl.ClickHouseClient;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

@Service
@Slf4j
public class AiToolRegistry {

    private final NamedParameterJdbcTemplate jdbc;
    private final ClickHouseClient clickHouse;
    private final RagSearchService ragSearchService;
    private final ObjectMapper objectMapper;

    public AiToolRegistry(
            NamedParameterJdbcTemplate jdbc,
            ObjectProvider<ClickHouseClient> clickHouseProvider,
            RagSearchService ragSearchService,
            ObjectProvider<ObjectMapper> mapperProvider) {
        this.jdbc = jdbc;
        this.clickHouse = clickHouseProvider.getIfAvailable();
        this.ragSearchService = ragSearchService;
        this.objectMapper = mapperProvider.getIfAvailable(ObjectMapper::new);
    }

    public record ToolResult(String toolName, String contextBlock, List<String> citations) {}

    public ToolResult searchPublicVacancies(String roleQuery, int limit) {
        String term = "%" + (roleQuery == null ? "" : roleQuery.trim()) + "%";
        List<String> rows = jdbc.query("""
                SELECT full_position_name, company_name, platform_code, url
                  FROM autooffer.v_vacancies_full
                 WHERE is_active = true
                   AND full_position_name ILIKE :q
                 ORDER BY updated_at DESC
                 LIMIT :lim
                """,
                new MapSqlParameterSource().addValue("q", term).addValue("lim", Math.max(1, Math.min(limit, 5))),
                (rs, n) -> String.format("- %s at %s (%s) [%s]",
                        rs.getString("full_position_name"),
                        rs.getString("company_name"),
                        rs.getString("platform_code"),
                        rs.getString("url")));

        String block = rows.isEmpty()
                ? "No matching public registry vacancies found."
                : "Public Registry Vacancies:\n" + String.join("\n", rows);
        return new ToolResult("search_public_vacancies", block, List.of("PostgreSQL:v_vacancies_full"));
    }

    public ToolResult getSkillDemandAnalytics(String positionQuery) {
        if (clickHouse != null) {
            try {
                String safePos = sanitizeClickHouseSearchTerm(positionQuery);
                String sql = safePos.isBlank()
                        ? "SELECT position_name, skill_name, total_vacancies FROM autooffer_olap.v_top_skills_by_position WHERE skill_rank <= 5 LIMIT 10"
                        : "SELECT position_name, skill_name, total_vacancies FROM autooffer_olap.v_top_skills_by_position WHERE position_name ILIKE '%"
                                + safePos + "%' AND skill_rank <= 8 ORDER BY skill_rank LIMIT 10";
                String json = clickHouse.queryJson(sql);
                JsonNode data = objectMapper.readTree(json).path("data");
                if (data.isArray() && !data.isEmpty()) {
                    List<String> lines = new ArrayList<>();
                    for (JsonNode row : data) {
                        lines.add(String.format("- %s (%s): %d vacancies",
                                row.path("skill_name").asText(),
                                row.path("position_name").asText(),
                                row.path("total_vacancies").asInt()));
                    }
                    return new ToolResult(
                            "get_skill_demand_analytics",
                            "Market Skill Demand (ClickHouse OLAP):\n" + String.join("\n", lines),
                            List.of("ClickHouse:v_top_skills_by_position"));
                }
            } catch (Exception ex) {
                log.debug("ClickHouse skill demand fallback to PostgreSQL: {}", ex.getMessage());
            }
        }

        List<String> pgRows = jdbc.query("""
                SELECT p.name AS pos_name, s.name AS skill_name, m.vacancy_count
                  FROM autooffer.mv_skill_hotwords m
                  JOIN autooffer.positions_dict p ON p.id = m.position_id
                  JOIN autooffer.skills s ON s.id = m.skill_id
                 ORDER BY m.vacancy_count DESC
                 LIMIT 8
                """,
                new MapSqlParameterSource(),
                (rs, n) -> String.format("- %s (%s): %d vacancies",
                        rs.getString("skill_name"),
                        rs.getString("pos_name"),
                        rs.getInt("vacancy_count")));

        return new ToolResult(
                "get_skill_demand_analytics",
                pgRows.isEmpty()
                        ? "No aggregated market skill hotwords available yet."
                        : "Market Skill Demand (PostgreSQL mv_skill_hotwords):\n" + String.join("\n", pgRows),
                List.of("PostgreSQL:mv_skill_hotwords"));
    }

    public ToolResult getSalaryBenchmarks() {
        if (clickHouse != null) {
            try {
                String json = clickHouse.queryJson("""
                        SELECT country_name, count() AS vacancies,
                               round(quantileExact(0.5)(salary_eur_mid), 2) AS median_eur
                          FROM autooffer_olap.stg_vacancies FINAL
                         WHERE is_active = 1 AND salary_eur_mid IS NOT NULL
                         GROUP BY country_name
                         ORDER BY vacancies DESC
                         LIMIT 5
                        """);
                JsonNode data = objectMapper.readTree(json).path("data");
                if (data.isArray() && !data.isEmpty()) {
                    List<String> lines = new ArrayList<>();
                    for (JsonNode row : data) {
                        lines.add(String.format("- %s: median %.2f EUR (%d vacancies)",
                                row.path("country_name").asText(),
                                row.path("median_eur").asDouble(),
                                row.path("vacancies").asInt()));
                    }
                    return new ToolResult(
                            "get_salary_benchmarks",
                            "Salary Benchmarks (ClickHouse OLAP):\n" + String.join("\n", lines),
                            List.of("ClickHouse:stg_vacancies"));
                }
            } catch (Exception ex) {
                log.debug("ClickHouse salary benchmark unavailable: {}", ex.getMessage());
            }
        }
        return new ToolResult(
                "get_salary_benchmarks",
                "Salary benchmark warehouse currently unavailable.",
                List.of());
    }

    public ToolResult searchKnowledgeBase(String query, String category, int topK) {
        List<RagSearchService.RagChunkHit> hits = ragSearchService.search(query, category, topK);
        if (hits.isEmpty()) {
            return new ToolResult("search_markdown_kb", "No matching Markdown KB guidance found.", List.of());
        }
        String block = hits.stream()
                .map(h -> String.format("[%s - %s]\n%s", h.title(), h.heading(), h.content()))
                .collect(Collectors.joining("\n\n"));
        List<String> citations = hits.stream()
                .map(h -> h.sourcePath() + "#" + h.heading())
                .distinct()
                .toList();
        return new ToolResult("search_markdown_kb", "Knowledge Base Guidance:\n" + block, citations);
    }

    public ToolResult lookupRegistrySelectors(String platformCode) {
        List<String> rows = jdbc.query("""
                SELECT task_code, element_type_code, selector_kind, selector_string, version
                  FROM autooffer.v_registry_selectors
                 WHERE platform_code = :code
                 ORDER BY task_code, element_type_code
                """,
                new MapSqlParameterSource("code", platformCode == null ? "" : platformCode.trim()),
                (rs, n) -> String.format("- %s.%s (%s v%d): %s",
                        rs.getString("task_code"),
                        rs.getString("element_type_code"),
                        rs.getString("selector_kind"),
                        rs.getInt("version"),
                        rs.getString("selector_string")));
        String block = rows.isEmpty()
                ? "No existing registry selectors for platform " + platformCode
                : "Existing Approved Selectors:\n" + String.join("\n", rows);
        return new ToolResult("lookup_registry_selectors", block, List.of("PostgreSQL:v_registry_selectors"));
    }

    private static String sanitizeClickHouseSearchTerm(String raw) {
        if (raw == null || raw.isBlank()) {
            return "";
        }
        String cleaned = raw.replaceAll("[^\\p{L}\\p{N}\\s+#./-]", "")
                .replaceAll("\\s+", " ")
                .trim();
        return cleaned.length() > 80 ? cleaned.substring(0, 80) : cleaned;
    }
}
