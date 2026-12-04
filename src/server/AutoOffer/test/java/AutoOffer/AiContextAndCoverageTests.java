package AutoOffer;

import AutoOffer.ai.config.AiProperties;
import AutoOffer.ai.controller.AdminAiController;
import AutoOffer.ai.controller.AiTaskController;
import AutoOffer.ai.dto.AiMatchRequest;
import AutoOffer.ai.dto.AiSelectorHelpRequest;
import AutoOffer.ai.dto.AiTailorLetterRequest;
import AutoOffer.ai.dto.AiTaskResponse;
import AutoOffer.ai.dto.AiTaskType;
import AutoOffer.ai.dto.AiUserPreferences;
import AutoOffer.ai.exception.AiRateLimitException;
import AutoOffer.ai.gateway.GeminiLlmClient;
import AutoOffer.ai.gateway.LlmEndpointConfig;
import AutoOffer.ai.gateway.LlmRequest;
import AutoOffer.ai.gateway.LlmResult;
import AutoOffer.ai.gateway.ModelRouter;
import AutoOffer.ai.gateway.OpenAiCompatibleLlmClient;
import AutoOffer.ai.metrics.AiMetricsService;
import AutoOffer.ai.pipeline.AiContextService;
import AutoOffer.ai.pipeline.AiPostprocessingService;
import AutoOffer.ai.pipeline.AiPreprocessingService;
import AutoOffer.ai.rag.RagSearchService;
import AutoOffer.ai.security.AiInputGuardrail;
import AutoOffer.ai.security.AiRateLimiter;
import AutoOffer.ai.service.AiOrchestratorService;
import AutoOffer.ai.tools.AiToolRegistry;
import AutoOffer.etl.ClickHouseClient;
import AutoOffer.security.DevicePrincipal;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.cache.concurrent.ConcurrentMapCacheManager;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class AiContextAndCoverageTests {

    private static AiProperties props(int rl) {
        return new AiProperties(
                true,
                "openai", "gpt-4o", "https://api.openai.com/v1/chat/completions", "sk-primary",
                "openai", "gpt-4o-mini", "https://api.openai.com/v1/chat/completions", "sk-fast",
                "ollama", "llama3.2", "http://localhost:11434/api/chat", "",
                "text-embedding-3-small", "https://api.openai.com/v1/embeddings",
                rl, 5000, 12000, 1000
        );
    }

    @Test
    void aiContextService_coversTemplatesSessionsCompressionHistoryFeedbackAndAnalytics() {
        NamedParameterJdbcTemplate jdbc = mock(NamedParameterJdbcTemplate.class);
        ModelRouter router = mock(ModelRouter.class);
        @SuppressWarnings("unchecked")
        ObjectProvider<ObjectMapper> omProvider = mock(ObjectProvider.class);
        when(omProvider.getIfAvailable(any())).thenReturn(new ObjectMapper());

        AiContextService service = new AiContextService(jdbc, router, omProvider);
        UUID deviceId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();

        when(jdbc.query(contains("FROM autooffer.ai_prompt_templates"), any(MapSqlParameterSource.class),
                org.mockito.ArgumentMatchers.<RowMapper<Object>>any()))
                .thenReturn(List.of());
        assertThat(service.listTemplates()).isEmpty();
        assertThatThrownBy(() -> service.getTemplate("missing"))
                .isInstanceOf(IllegalStateException.class);

        when(jdbc.queryForObject(contains("INSERT INTO autooffer.ai_task_sessions"), any(MapSqlParameterSource.class), eq(UUID.class)))
                .thenReturn(sessionId);
        var createdSession = service.ensureSessionAndLoadHistory(
                deviceId, null, AiTaskType.COVER_LETTER, "vac-1", AiUserPreferences.defaults());
        assertThat(createdSession.sessionId()).isEqualTo(sessionId);
        assertThat(createdSession.recentTurns()).isEmpty();

        when(jdbc.queryForList(contains("FROM autooffer.ai_task_sessions"), any(MapSqlParameterSource.class)))
                .thenReturn(List.of(Map.of("id", sessionId)));
        List<Map<String, Object>> sixTurns = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            sixTurns.add(Map.of("user_additional_prompt", "Refine " + i, "response_text", "Draft " + i));
        }
        when(jdbc.queryForList(contains("FROM autooffer.ai_call_history"), any(MapSqlParameterSource.class)))
                .thenReturn(sixTurns);
        when(jdbc.query(contains("WHERE code = :code"), any(MapSqlParameterSource.class),
                org.mockito.ArgumentMatchers.<RowMapper<AiContextService.PromptTemplateRecord>>any()))
                .thenReturn(List.of(new AiContextService.PromptTemplateRecord(
                        "context_compress", "Compress", "compress", "sys", "{{history}}", "text", 1)));
        when(router.executeWithFallback(eq(AiTaskType.COMPRESS), eq(""), any()))
                .thenReturn(new ModelRouter.RoutedCompletion(
                        new LlmResult("openai", "gpt-4o-mini", "Summary of prior 2 turns", 40, 20),
                        false,
                        BigDecimal.ZERO));

        var loadedSession = service.ensureSessionAndLoadHistory(
                deviceId, sessionId, AiTaskType.COVER_LETTER, "vac-1", AiUserPreferences.defaults());
        assertThat(loadedSession.compressedSummary()).isEqualTo("Summary of prior 2 turns");
        assertThat(loadedSession.recentTurns()).hasSize(8);

        UUID callId = UUID.randomUUID();
        when(jdbc.queryForObject(contains("INSERT INTO autooffer.ai_call_history"), any(MapSqlParameterSource.class), eq(UUID.class)))
                .thenReturn(callId);
        assertThat(service.recordCall(
                sessionId, deviceId, AiTaskType.MATCH, "match_analysis", "prompt",
                "en", "VACANCY_RESUME_MATCH", "openai", "gpt-4o", false,
                "{\"score\":90}", Map.of("score", 90), List.of("src:1"), List.of("tool:1"),
                100, 50, new BigDecimal("0.001000"), 120)).isEqualTo(callId);

        when(jdbc.update(contains("SET feedback_rating"), any(MapSqlParameterSource.class))).thenReturn(1);
        service.submitFeedback(deviceId, callId, 1, "great");
        assertThatThrownBy(() -> service.submitFeedback(deviceId, callId, 0, "bad"))
                .isInstanceOf(ResponseStatusException.class);
        when(jdbc.update(contains("SET feedback_rating"), any(MapSqlParameterSource.class))).thenReturn(0);
        assertThatThrownBy(() -> service.submitFeedback(deviceId, callId, -1, "missing"))
                .isInstanceOf(ResponseStatusException.class);

        service.resetSession(deviceId, sessionId);
        verify(jdbc).update(contains("UPDATE autooffer.ai_task_sessions"), any(MapSqlParameterSource.class));

        when(jdbc.queryForMap(contains("total_calls"), any(MapSqlParameterSource.class)))
                .thenReturn(Map.of(
                        "total_calls", 4L,
                        "avg_lat", 250.5,
                        "sum_ptok", 400L,
                        "sum_ctok", 200L,
                        "sum_cost", new BigDecimal("0.004000"),
                        "pos_fb", 3L,
                        "neg_fb", 1L));
        doAnswer(inv -> {
            RowCallbackHandler rch = inv.getArgument(2);
            ResultSet rs = mock(ResultSet.class);
            when(rs.getString("task_type")).thenReturn("match");
            when(rs.getLong("cnt")).thenReturn(4L);
            rch.processRow(rs);
            return null;
        }).when(jdbc).query(contains("GROUP BY task_type"), any(MapSqlParameterSource.class), any(RowCallbackHandler.class));
        doAnswer(inv -> {
            RowCallbackHandler rch = inv.getArgument(2);
            ResultSet rs = mock(ResultSet.class);
            when(rs.getString("model_used")).thenReturn("gpt-4o");
            when(rs.getLong("cnt")).thenReturn(4L);
            rch.processRow(rs);
            return null;
        }).when(jdbc).query(contains("GROUP BY model_used"), any(MapSqlParameterSource.class), any(RowCallbackHandler.class));

        var analytics = service.getAnalytics(deviceId);
        assertThat(analytics.totalCalls()).isEqualTo(4L);
        assertThat(analytics.callsByTask()).containsEntry("match", 4L);
        assertThat(analytics.callsByModel()).containsEntry("gpt-4o", 4L);
    }

    @Test
    void rateLimiterRedisPathAndToolRegistryFallbacksAndVectorRag_areCovered() {
        StringRedisTemplate redis = mock(StringRedisTemplate.class);
        @SuppressWarnings("unchecked")
        ValueOperations<String, String> ops = mock(ValueOperations.class);
        when(redis.opsForValue()).thenReturn(ops);
        when(ops.increment(anyString())).thenReturn(1L, 3L);

        AiRateLimiter limiter = new AiRateLimiter(singleProvider(redis), props(2));
        UUID deviceId = UUID.randomUUID();
        assertThat(limiter.tryConsume(deviceId)).isTrue();
        verify(redis).expire(anyString(), eq(Duration.ofSeconds(65)));
        assertThatThrownBy(() -> limiter.tryConsume(deviceId))
                .isInstanceOf(AiRateLimitException.class);

        when(ops.increment(anyString())).thenThrow(new RuntimeException("redis down"));
        assertThat(limiter.tryConsume(UUID.randomUUID())).isTrue();

        NamedParameterJdbcTemplate jdbc = mock(NamedParameterJdbcTemplate.class);
        ModelRouter router = mock(ModelRouter.class);
        when(router.embed("query")).thenReturn(List.of(0.1, 0.2));
        when(jdbc.query(contains("c.embedding <=>"), any(MapSqlParameterSource.class),
                org.mockito.ArgumentMatchers.<RowMapper<RagSearchService.RagChunkHit>>any()))
                .thenReturn(List.of(new RagSearchService.RagChunkHit(
                        UUID.randomUUID(), "classpath:ai/kb/03.md", "Selectors", "selectors", "Cards", "Use data-testid", 0.95)));

        RagSearchService rag = new RagSearchService(jdbc, router, new ConcurrentMapCacheManager("aiEmbeddings"));
        assertThat(rag.search("query", "selectors", 3)).hasSize(1);
        assertThat(rag.search("query", "selectors", 3)).hasSize(1);
        verify(router, org.mockito.Mockito.times(1)).embed("query");

        ClickHouseClient ch = mock(ClickHouseClient.class);
        when(ch.queryJson(anyString())).thenThrow(new RuntimeException("ch unavailable"));
        @SuppressWarnings("unchecked")
        ObjectProvider<ObjectMapper> omProvider = mock(ObjectProvider.class);
        when(omProvider.getIfAvailable(any())).thenReturn(new ObjectMapper());
        AiToolRegistry registry = new AiToolRegistry(jdbc, singleProvider(ch), rag, omProvider);

        when(jdbc.query(contains("v_vacancies_full"), any(MapSqlParameterSource.class),
                org.mockito.ArgumentMatchers.<RowMapper<String>>any()))
                .thenReturn(List.of("- Java Dev at Acme (indeed.com) [https://indeed.com/1]"));
        assertThat(registry.searchPublicVacancies("Java", 3).contextBlock()).contains("Acme");

        when(jdbc.query(contains("mv_skill_hotwords"), any(MapSqlParameterSource.class),
                org.mockito.ArgumentMatchers.<RowMapper<String>>any()))
                .thenReturn(List.of("- Java (Backend): 12 vacancies"));
        assertThat(registry.getSkillDemandAnalytics("Backend").citations()).containsExactly("PostgreSQL:mv_skill_hotwords");
        assertThat(registry.getSalaryBenchmarks().contextBlock()).contains("unavailable");

        when(jdbc.query(contains("v_registry_selectors"), any(MapSqlParameterSource.class),
                org.mockito.ArgumentMatchers.<RowMapper<String>>any()))
                .thenReturn(List.of("- parse_vacancy_list.title (css v1): h2.title"));
        assertThat(registry.lookupRegistrySelectors("indeed.com").contextBlock()).contains("h2.title");
    }

    @Test
    void gatewaysAndOrchestratorAndControllers_coverAllTaskFlowsAndStreaming() {
        RestClient.Builder openAiBuilder = RestClient.builder();
        MockRestServiceServer openAiServer = MockRestServiceServer.bindTo(openAiBuilder).build();
        openAiServer.expect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"data\":[{\"embedding\":[0.25,0.75]}]}", MediaType.APPLICATION_JSON));
        openAiServer.expect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"message\":{\"content\":\"{\\\"ok\\\":true}\"},\"prompt_eval_count\":10,\"eval_count\":5}", MediaType.APPLICATION_JSON));

        RestClient.Builder gemBuilder = RestClient.builder();
        MockRestServiceServer gemServer = MockRestServiceServer.bindTo(gemBuilder).build();
        gemServer.expect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"embedding\":{\"values\":[0.5,0.5]}}", MediaType.APPLICATION_JSON));

        @SuppressWarnings("unchecked")
        ObjectProvider<ObjectMapper> omProvider = mock(ObjectProvider.class);
        when(omProvider.getIfAvailable(any())).thenReturn(new ObjectMapper());

        OpenAiCompatibleLlmClient openAi = new OpenAiCompatibleLlmClient(singleProvider(openAiBuilder), omProvider);
        GeminiLlmClient gemini = new GeminiLlmClient(singleProvider(gemBuilder), omProvider);

        assertThat(openAi.embed(
                new LlmEndpointConfig("openai", "gpt-4o", "https://api.openai.com/v1/chat/completions", "sk"),
                "text-embedding-3-small", "https://api.openai.com/v1/embeddings", "hello")).containsExactly(0.25, 0.75);
        LlmResult ollamaRes = openAi.chat(
                new LlmEndpointConfig("ollama", "llama3.2", "http://localhost:11434/api/chat", ""),
                new LlmRequest("sys", List.of(new LlmRequest.MessageTurn("user", "prev")), "next", true, 0.1));
        assertThat(ollamaRes.completionTokens()).isEqualTo(5);

        assertThat(gemini.embed(
                new LlmEndpointConfig("gemini", "gemini-2.5-flash", "https://generativelanguage.googleapis.com/v1beta", "key"),
                "text-embedding-004", "", "hello")).containsExactly(0.5, 0.5);

        openAiServer.verify();
        gemServer.verify();

        @SuppressWarnings("unchecked")
        ObjectProvider<StringRedisTemplate> noRedis = mock(ObjectProvider.class);
        AiRateLimiter limiter = new AiRateLimiter(noRedis, props(50));
        AiInputGuardrail guardrail = new AiInputGuardrail(props(50));
        AiPreprocessingService pre = new AiPreprocessingService();
        AiToolRegistry tools = mock(AiToolRegistry.class);
        when(tools.getSkillDemandAnalytics(any())).thenReturn(new AiToolRegistry.ToolResult("get_skill_demand_analytics", "Java: 10", List.of("ClickHouse:v_top_skills_by_position")));
        when(tools.searchKnowledgeBase(anyString(), anyString(), eq(3))).thenReturn(new AiToolRegistry.ToolResult("search_markdown_kb", "KB tip", List.of("classpath:ai/kb/01.md")));
        when(tools.lookupRegistrySelectors(any())).thenReturn(new AiToolRegistry.ToolResult("lookup_registry_selectors", "title: h2", List.of("PostgreSQL:v_registry_selectors")));

        AiContextService ctx = mock(AiContextService.class);
        UUID sessionId = UUID.randomUUID();
        UUID deviceId = UUID.randomUUID();
        when(ctx.getTemplate("system_core")).thenReturn(new AiContextService.PromptTemplateRecord("system_core", "Core", "system", "sys", "{{task_prompt}}", "markdown", 1));
        when(ctx.getTemplate("match_analysis")).thenReturn(new AiContextService.PromptTemplateRecord("match_analysis", "M", "match", "sys", "{{vacancy}} {{resume}} {{context}} {{additional_prompt}}", "json", 1));
        when(ctx.getTemplate("cover_letter_tailor")).thenReturn(new AiContextService.PromptTemplateRecord("cover_letter_tailor", "L", "cover_letter", "sys", "{{template_style}} {{vacancy}} {{resume}} {{context}} {{additional_prompt}}", "markdown", 1));
        when(ctx.getTemplate("selector_repair")).thenReturn(new AiContextService.PromptTemplateRecord("selector_repair", "S", "selector_help", "sys", "{{platform}} {{failing_fields}} {{current_selectors}} {{dom_snippet}} {{context}} {{additional_prompt}}", "json", 1));
        when(ctx.ensureSessionAndLoadHistory(eq(deviceId), any(), any(), any(), any()))
                .thenReturn(new AiContextService.SessionContext(sessionId, "prior summary", List.of()));
        when(ctx.recordCall(any(), any(), any(), any(), any(), any(), any(), any(), any(), eq(false), any(), any(), any(), any(), eq(10), eq(10), any(), any(Integer.class)))
                .thenReturn(UUID.randomUUID());

        ModelRouter router = mock(ModelRouter.class);
        when(router.executeWithFallback(any(), anyString(), any()))
                .thenReturn(new ModelRouter.RoutedCompletion(new LlmResult("openai", "gpt-4o", "{\"score\":85}", 10, 10), false, BigDecimal.ZERO));

        AiOrchestratorService orchestrator = new AiOrchestratorService(
                limiter, guardrail, pre, tools, ctx, router,
                new AiPostprocessingService(omProvider),
                new AiMetricsService(new SimpleMeterRegistry()),
                new ConcurrentMapCacheManager("aiResponses"),
                omProvider);

        AiTaskResponse match1 = orchestrator.runMatch(deviceId, new AiMatchRequest(null, null, "Backend", "Java", "Java", "", null), null);
        AiTaskResponse match2 = orchestrator.runMatch(deviceId, new AiMatchRequest(null, null, "Backend", "Java", "Java", "", null), null);
        assertThat(match2.callId()).isEqualTo(match1.callId());

        assertThat(orchestrator.runTailorLetter(deviceId, new AiTailorLetterRequest(
                sessionId, null, "formal_corporate", "Java", "Java", "Draft text", "Shorten", AiUserPreferences.defaults()), null).taskType())
                .isEqualTo("cover_letter");
        assertThat(orchestrator.runSelectorHelp(deviceId, new AiSelectorHelpRequest(
                null, "indeed.com", List.of("title"), Map.of("title", ".old"), "<div><h2>Job</h2></div>", "", null), null).taskType())
                .isEqualTo("selector_help");

        AiTaskController controller = new AiTaskController(orchestrator, ctx, new AiMetricsService(new SimpleMeterRegistry()));
        DevicePrincipal principal = new DevicePrincipal(deviceId, UUID.randomUUID());
        assertThat(controller.templates().getStatusCode().value()).isEqualTo(200);
        assertThat(controller.match(principal, new AiMatchRequest(null, null, "Backend", "Java", "Java", "", null)).getStatusCode().value()).isEqualTo(200);
        assertThat(controller.tailorLetter(principal, new AiTailorLetterRequest(null, null, "formal_corporate", "Java", "Java", "", "", null)).getStatusCode().value()).isEqualTo(200);
        assertThat(controller.selectorHelp(principal, new AiSelectorHelpRequest(null, "indeed.com", List.of(), Map.of(), "<div>Job</div>", "", null)).getStatusCode().value()).isEqualTo(200);
        assertThat(controller.streamMatch(principal, new AiMatchRequest(null, null, "Backend", "Java", "Java", "", null))).isNotNull();
        assertThat(controller.streamTailorCv(principal, new AutoOffer.ai.dto.AiTailorCvRequest(null, null, "conservative", "Java", "Java", "", null))).isNotNull();
        assertThat(controller.streamTailorLetter(principal, new AiTailorLetterRequest(null, null, "formal_corporate", "Java", "Java", "", "", null))).isNotNull();
        assertThat(controller.history(principal, null, 20).getStatusCode().value()).isEqualTo(200);
        assertThat(controller.deviceAnalytics(principal).getStatusCode().value()).isEqualTo(200);

        AdminAiController adminAi = new AdminAiController(mock(AutoOffer.ai.rag.MarkdownKbIngestionService.class), ctx);
        assertThat(adminAi.globalAnalytics().getStatusCode().value()).isEqualTo(200);
    }

    private static <T> ObjectProvider<T> singleProvider(T instance) {
        return new ObjectProvider<>() {
            @Override public T getObject() { return instance; }
            @Override public T getObject(Object... args) { return instance; }
            @Override public T getIfAvailable() { return instance; }
            @Override public T getIfUnique() { return instance; }
        };
    }
}
