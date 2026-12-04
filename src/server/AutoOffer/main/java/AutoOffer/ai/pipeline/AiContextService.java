package AutoOffer.ai.pipeline;

import AutoOffer.ai.dto.AiHistoryItemDto;
import AutoOffer.ai.dto.AiPromptTemplateDto;
import AutoOffer.ai.dto.AiTaskType;
import AutoOffer.ai.dto.AiUsageAnalyticsDto;
import AutoOffer.ai.dto.AiUserPreferences;
import AutoOffer.ai.gateway.LlmRequest;
import AutoOffer.ai.gateway.ModelRouter;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@Slf4j
public class AiContextService {

    private static final int COMPRESS_THRESHOLD_TURNS = 6;
    private static final int KEEP_RECENT_TURNS = 4;

    private final NamedParameterJdbcTemplate jdbc;
    private final ModelRouter modelRouter;
    private final ObjectMapper objectMapper;

    public AiContextService(
            NamedParameterJdbcTemplate jdbc,
            ModelRouter modelRouter,
            ObjectProvider<ObjectMapper> mapperProvider) {
        this.jdbc = jdbc;
        this.modelRouter = modelRouter;
        this.objectMapper = mapperProvider.getIfAvailable(ObjectMapper::new);
    }

    public record PromptTemplateRecord(
            String code,
            String name,
            String taskType,
            String systemPrompt,
            String userPromptTemplate,
            String outputFormat,
            int version
    ) {}

    public record SessionContext(UUID sessionId, String compressedSummary, List<LlmRequest.MessageTurn> recentTurns) {}

    @Transactional(readOnly = true)
    public List<AiPromptTemplateDto> listTemplates() {
        return jdbc.query("""
                SELECT code, name, task_type, output_format, version
                  FROM autooffer.ai_prompt_templates
                 WHERE is_active = true
                 ORDER BY task_type, code
                """,
                new MapSqlParameterSource(),
                (rs, n) -> new AiPromptTemplateDto(
                        rs.getString("code"),
                        rs.getString("name"),
                        rs.getString("task_type"),
                        rs.getString("output_format"),
                        rs.getInt("version")
                ));
    }

    @Transactional(readOnly = true)
    public PromptTemplateRecord getTemplate(String code) {
        List<PromptTemplateRecord> rows = jdbc.query("""
                SELECT code, name, task_type, system_prompt, user_prompt_template, output_format, version
                  FROM autooffer.ai_prompt_templates
                 WHERE code = :code AND is_active = true
                """,
                new MapSqlParameterSource("code", code),
                (rs, n) -> new PromptTemplateRecord(
                        rs.getString("code"),
                        rs.getString("name"),
                        rs.getString("task_type"),
                        rs.getString("system_prompt"),
                        rs.getString("user_prompt_template"),
                        rs.getString("output_format"),
                        rs.getInt("version")
                ));
        if (rows.isEmpty()) {
            throw new IllegalStateException("Active prompt template not found: " + code);
        }
        return rows.get(0);
    }

    @Transactional
    public SessionContext ensureSessionAndLoadHistory(
            UUID deviceId,
            UUID requestedSessionId,
            AiTaskType taskType,
            String targetRef,
            AiUserPreferences prefs) {
        UUID sessionId = requestedSessionId;
        String summary = null;

        if (sessionId != null) {
            List<Map<String, Object>> existing = jdbc.queryForList("""
                    SELECT id, compressed_summary
                      FROM autooffer.ai_task_sessions
                     WHERE id = CAST(:sid AS uuid) AND device_id = CAST(:did AS uuid) AND is_active = true
                    """,
                    new MapSqlParameterSource().addValue("sid", sessionId).addValue("did", deviceId));
            if (existing.isEmpty()) {
                sessionId = null;
            } else {
                summary = (String) existing.get(0).get("compressed_summary");
            }
        }

        if (sessionId == null) {
            String prefsJson = toJson(prefs != null ? prefs : AiUserPreferences.defaults());
            sessionId = jdbc.queryForObject("""
                    INSERT INTO autooffer.ai_task_sessions (device_id, task_type, target_ref, title, preferences_json)
                    VALUES (CAST(:did AS uuid), :tt, :ref, :title, CAST(:prefs AS jsonb))
                    RETURNING id
                    """,
                    new MapSqlParameterSource()
                            .addValue("did", deviceId)
                            .addValue("tt", taskType.dbValue())
                            .addValue("ref", targetRef)
                            .addValue("title", taskType.name() + (targetRef != null ? " · " + targetRef : ""))
                            .addValue("prefs", prefsJson),
                    UUID.class);
            return new SessionContext(sessionId, null, List.of());
        }

        List<Map<String, Object>> rawMessages = jdbc.queryForList("""
                SELECT user_additional_prompt, response_text
                  FROM autooffer.ai_call_history
                 WHERE session_id = CAST(:sid AS uuid) AND device_id = CAST(:did AS uuid)
                 ORDER BY created_at DESC
                 LIMIT 10
                """,
                new MapSqlParameterSource().addValue("sid", sessionId).addValue("did", deviceId));

        if (rawMessages.size() >= COMPRESS_THRESHOLD_TURNS
                && (summary == null || summary.isBlank() || rawMessages.size() >= 10)) {
            summary = compressOlderHistory(sessionId, rawMessages, summary);
        }

        List<LlmRequest.MessageTurn> turns = new ArrayList<>();
        List<Map<String, Object>> recent = rawMessages.subList(0, Math.min(KEEP_RECENT_TURNS, rawMessages.size()));
        List<Map<String, Object>> chronological = new ArrayList<>(recent);
        Collections.reverse(chronological);

        for (Map<String, Object> m : chronological) {
            String userPrompt = (String) m.get("user_additional_prompt");
            String assistantResp = (String) m.get("response_text");
            if (userPrompt != null && !userPrompt.isBlank()) {
                turns.add(new LlmRequest.MessageTurn("user", userPrompt));
            }
            if (assistantResp != null && !assistantResp.isBlank()) {
                String trimmedResp = assistantResp.length() > 1500
                        ? assistantResp.substring(0, 1500) + "..."
                        : assistantResp;
                turns.add(new LlmRequest.MessageTurn("assistant", trimmedResp));
            }
        }
        return new SessionContext(sessionId, summary, turns);
    }

    @Transactional
    public UUID recordCall(
            UUID sessionId,
            UUID deviceId,
            AiTaskType taskType,
            String templateCode,
            String additionalPrompt,
            String language,
            String intent,
            String provider,
            String model,
            boolean fallbackUsed,
            String responseText,
            Map<String, Object> structuredOutput,
            List<String> citations,
            List<String> toolsUsed,
            int promptTokens,
            int completionTokens,
            BigDecimal estimatedCostUsd,
            int latencyMs) {
        return jdbc.queryForObject("""
                INSERT INTO autooffer.ai_call_history (
                    session_id, device_id, task_type, template_code, user_additional_prompt,
                    detected_language, detected_intent, provider_name, model_used, fallback_used,
                    response_text, structured_output, citations, tools_used,
                    prompt_tokens, completion_tokens, estimated_cost_usd, latency_ms
                ) VALUES (
                    CAST(:sid AS uuid), CAST(:did AS uuid), :tt, :tpl, :prompt,
                    :lang, :intent, :prov, :model, :fb,
                    :resp, CAST(:struct AS jsonb), CAST(:cites AS jsonb), CAST(:tools AS jsonb),
                    :ptok, :ctok, :cost, :lat
                )
                RETURNING id
                """,
                new MapSqlParameterSource()
                        .addValue("sid", sessionId)
                        .addValue("did", deviceId)
                        .addValue("tt", taskType.dbValue())
                        .addValue("tpl", templateCode)
                        .addValue("prompt", additionalPrompt)
                        .addValue("lang", language)
                        .addValue("intent", intent)
                        .addValue("prov", provider)
                        .addValue("model", model)
                        .addValue("fb", fallbackUsed)
                        .addValue("resp", responseText)
                        .addValue("struct", structuredOutput != null ? toJson(structuredOutput) : null)
                        .addValue("cites", toJson(citations != null ? citations : List.of()))
                        .addValue("tools", toJson(toolsUsed != null ? toolsUsed : List.of()))
                        .addValue("ptok", promptTokens)
                        .addValue("ctok", completionTokens)
                        .addValue("cost", estimatedCostUsd != null ? estimatedCostUsd : BigDecimal.ZERO)
                        .addValue("lat", latencyMs),
                UUID.class);
    }

    @Transactional(readOnly = true)
    public List<AiHistoryItemDto> getHistory(UUID deviceId, String taskType, int limit) {
        String filter = (taskType == null || taskType.isBlank()) ? null : taskType.trim();
        return jdbc.query("""
                SELECT id, session_id, task_type, template_code, user_additional_prompt,
                       detected_language, detected_intent, provider_name, model_used, fallback_used,
                       response_text, structured_output, citations, tools_used,
                       prompt_tokens, completion_tokens, estimated_cost_usd, latency_ms,
                       feedback_rating, feedback_note, created_at
                  FROM autooffer.ai_call_history
                WHERE device_id = CAST(:did AS uuid)
                  AND (CAST(:tt AS varchar) IS NULL OR task_type = CAST(:tt AS varchar))
                ORDER BY created_at DESC
                 LIMIT :lim
                """,
                new MapSqlParameterSource()
                        .addValue("did", deviceId)
                        .addValue("tt", filter)
                        .addValue("lim", Math.max(1, Math.min(limit, 100))),
                (rs, n) -> new AiHistoryItemDto(
                        rs.getObject("id", UUID.class),
                        rs.getObject("session_id", UUID.class),
                        rs.getString("task_type"),
                        rs.getString("template_code"),
                        rs.getString("user_additional_prompt"),
                        rs.getString("detected_language"),
                        rs.getString("detected_intent"),
                        rs.getString("provider_name"),
                        rs.getString("model_used"),
                        rs.getBoolean("fallback_used"),
                        rs.getString("response_text"),
                        fromJsonMap(rs.getString("structured_output")),
                        fromJsonList(rs.getString("citations")),
                        fromJsonList(rs.getString("tools_used")),
                        rs.getInt("prompt_tokens"),
                        rs.getInt("completion_tokens"),
                        rs.getBigDecimal("estimated_cost_usd"),
                        rs.getInt("latency_ms"),
                        (Integer) rs.getObject("feedback_rating"),
                        rs.getString("feedback_note"),
                        rs.getObject("created_at", OffsetDateTime.class)
                ));
    }

    @Transactional
    public void submitFeedback(UUID deviceId, UUID callId, int rating, String note) {
        if (rating != -1 && rating != 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "rating must be 1 or -1");
        }
        int updated = jdbc.update("""
                UPDATE autooffer.ai_call_history
                   SET feedback_rating = :rating,
                       feedback_note = :note
                 WHERE id = CAST(:id AS uuid) AND device_id = CAST(:did AS uuid)
                """,
                new MapSqlParameterSource()
                        .addValue("id", callId)
                        .addValue("did", deviceId)
                        .addValue("rating", rating)
                        .addValue("note", note));
        if (updated == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "AI history entry not found");
        }
    }

    @Transactional
    public void resetSession(UUID deviceId, UUID sessionId) {
        jdbc.update("""
                UPDATE autooffer.ai_task_sessions
                   SET is_active = false
                 WHERE id = CAST(:sid AS uuid) AND device_id = CAST(:did AS uuid)
                """,
                new MapSqlParameterSource().addValue("sid", sessionId).addValue("did", deviceId));
    }

    @Transactional(readOnly = true)
    public AiUsageAnalyticsDto getAnalytics(UUID deviceIdOrNull) {
        MapSqlParameterSource params = new MapSqlParameterSource("did", deviceIdOrNull);
        Map<String, Object> agg = jdbc.queryForMap("""
                SELECT count(*) AS total_calls,
                       coalesce(avg(latency_ms), 0) AS avg_lat,
                       coalesce(sum(prompt_tokens), 0) AS sum_ptok,
                       coalesce(sum(completion_tokens), 0) AS sum_ctok,
                       coalesce(sum(estimated_cost_usd), 0) AS sum_cost,
                       count(*) FILTER (WHERE feedback_rating = 1) AS pos_fb,
                       count(*) FILTER (WHERE feedback_rating = -1) AS neg_fb
                  FROM autooffer.ai_call_history
                 WHERE (CAST(:did AS uuid) IS NULL OR device_id = CAST(:did AS uuid))
                """, params);

        Map<String, Long> byTask = new LinkedHashMap<>();
        jdbc.query("""
                SELECT task_type, count(*) AS cnt
                  FROM autooffer.ai_call_history
                 WHERE (CAST(:did AS uuid) IS NULL OR device_id = CAST(:did AS uuid))
                 GROUP BY task_type
                """, params, rs -> {
            byTask.put(rs.getString("task_type"), rs.getLong("cnt"));
        });

        Map<String, Long> byModel = new LinkedHashMap<>();
        jdbc.query("""
                SELECT model_used, count(*) AS cnt
                  FROM autooffer.ai_call_history
                 WHERE (CAST(:did AS uuid) IS NULL OR device_id = CAST(:did AS uuid))
                 GROUP BY model_used
                """, params, rs -> {
            byModel.put(rs.getString("model_used"), rs.getLong("cnt"));
        });

        return new AiUsageAnalyticsDto(
                ((Number) agg.get("total_calls")).longValue(),
                ((Number) agg.get("avg_lat")).doubleValue(),
                ((Number) agg.get("sum_ptok")).longValue(),
                ((Number) agg.get("sum_ctok")).longValue(),
                (BigDecimal) agg.get("sum_cost"),
                ((Number) agg.get("pos_fb")).longValue(),
                ((Number) agg.get("neg_fb")).longValue(),
                byTask,
                byModel
        );
    }

    private String compressOlderHistory(
            UUID sessionId,
            List<Map<String, Object>> rawMessages,
            String previousSummary) {
        List<Map<String, Object>> older = rawMessages.subList(KEEP_RECENT_TURNS, rawMessages.size());
        StringBuilder sb = new StringBuilder();
        if (previousSummary != null && !previousSummary.isBlank()) {
            sb.append("Previous summary: ").append(previousSummary).append("\n");
        }
        for (Map<String, Object> m : older) {
            sb.append("User: ").append(m.get("user_additional_prompt")).append("\n");
            String r = String.valueOf(m.get("response_text"));
            sb.append("Result: ").append(r.length() > 300 ? r.substring(0, 300) : r).append("\n");
        }
        String compressed = sb.toString();
        try {
            PromptTemplateRecord tpl = getTemplate("context_compress");
            var routed = modelRouter.executeWithFallback(
                    AiTaskType.COMPRESS,
                    "",
                    new LlmRequest(
                            tpl.systemPrompt(),
                            List.of(),
                            tpl.userPromptTemplate().replace("{{history}}", compressed),
                            false,
                            0.1));
            compressed = routed.result().content();
        } catch (RuntimeException ex) {
            log.debug("Using extractive summary compression fallback: {}", ex.getMessage());
        }
        jdbc.update("""
                UPDATE autooffer.ai_task_sessions
                   SET compressed_summary = :sum
                 WHERE id = CAST(:sid AS uuid)
                """,
                new MapSqlParameterSource().addValue("sid", sessionId).addValue("sum", compressed));
        return compressed;
    }

    private String toJson(Object obj) {
        try {
            return objectMapper.writeValueAsString(obj);
        } catch (Exception ex) {
            return "{}";
        }
    }

    private Map<String, Object> fromJsonMap(String json) {
        if (json == null || json.isBlank()) {
            return null;
        }
        try {
            return objectMapper.readValue(json, new TypeReference<>() {});
        } catch (Exception ex) {
            return null;
        }
    }

    private List<String> fromJsonList(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<>() {});
        } catch (Exception ex) {
            return List.of();
        }
    }
}
