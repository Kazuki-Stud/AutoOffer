package AutoOffer.ai.service;

import AutoOffer.ai.dto.AiMatchRequest;
import AutoOffer.ai.dto.AiSelectorHelpRequest;
import AutoOffer.ai.dto.AiTailorCvRequest;
import AutoOffer.ai.dto.AiTailorLetterRequest;
import AutoOffer.ai.dto.AiTaskResponse;
import AutoOffer.ai.dto.AiTaskType;
import AutoOffer.ai.dto.AiUserPreferences;
import AutoOffer.ai.gateway.LlmRequest;
import AutoOffer.ai.gateway.ModelRouter;
import AutoOffer.ai.metrics.AiMetricsService;
import AutoOffer.ai.pipeline.AiContextService;
import AutoOffer.ai.pipeline.AiPostprocessingService;
import AutoOffer.ai.pipeline.AiPreprocessingService;
import AutoOffer.ai.security.AiInputGuardrail;
import AutoOffer.ai.security.AiRateLimiter;
import AutoOffer.ai.tools.AiToolRegistry;
import AutoOffer.configuration.CacheNames;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Consumer;

@Service
@RequiredArgsConstructor
@Slf4j
public class AiOrchestratorService {

    private final AiRateLimiter rateLimiter;
    private final AiInputGuardrail guardrail;
    private final AiPreprocessingService preprocessing;
    private final AiToolRegistry tools;
    private final AiContextService contextService;
    private final ModelRouter modelRouter;
    private final AiPostprocessingService postprocessing;
    private final AiMetricsService metrics;
    private final CacheManager cacheManager;
    private final ObjectProvider<ObjectMapper> mapperProvider;

    public AiTaskResponse runMatch(UUID deviceId, AiMatchRequest req, Consumer<String> stageListener) {
        return executeTask(
                deviceId,
                AiTaskType.MATCH,
                "match_analysis",
                req.sessionId(),
                req.vacancyId() != null ? req.vacancyId().toString() : req.positionName(),
                req.vacancyText(),
                req.resumeText(),
                req.additionalPrompt(),
                req.preferences(),
                stageListener,
                (tpl, pre, session, toolsUsed, citations) -> {
                    String vac = guardrail.validateAndSanitizeData(req.vacancyText(), "vacancyText", true);
                    String res = guardrail.validateAndSanitizeData(req.resumeText(), "resumeText", true);
                    AiUserPreferences prefs = req.preferences() != null ? req.preferences() : AiUserPreferences.defaults();

                    StringBuilder ctx = new StringBuilder();
                    ctx.append("Preferences: ").append(prefs.summaryLine()).append("\n\n");
                    if (session.compressedSummary() != null && !session.compressedSummary().isBlank()) {
                        ctx.append("Prior Iteration Summary:\n").append(session.compressedSummary()).append("\n\n");
                    }
                    appendToolResult(tools.getSkillDemandAnalytics(req.positionName()), ctx, toolsUsed, citations);
                    appendToolResult(tools.searchKnowledgeBase(vac, "matching", 3), ctx, toolsUsed, citations);

                    String lowerSignals = (vac + " " + pre.normalizedAdditionalPrompt()).toLowerCase();
                    if ("MATCH_WITH_MARKET_CONTEXT".equals(pre.detectedIntent())
                            || lowerSignals.contains("salary")
                            || lowerSignals.contains("compensation")
                            || lowerSignals.contains("eur")) {
                        appendToolResult(tools.getSalaryBenchmarks(), ctx, toolsUsed, citations);
                    }
                    if (req.positionName() != null && !req.positionName().isBlank()) {
                        appendToolResult(tools.searchPublicVacancies(req.positionName(), 3), ctx, toolsUsed, citations);
                    }

                    return tpl.userPromptTemplate()
                            .replace("{{vacancy}}", vac)
                            .replace("{{resume}}", res)
                            .replace("{{context}}", ctx.toString().trim())
                            .replace("{{additional_prompt}}", pre.normalizedAdditionalPrompt());
                });
    }

    public AiTaskResponse runTailorCv(UUID deviceId, AiTailorCvRequest req, Consumer<String> stageListener) {
        return executeTask(
                deviceId,
                AiTaskType.CV_TAILOR,
                "cv_tailor",
                req.sessionId(),
                req.vacancyId() != null ? req.vacancyId().toString() : req.strategy(),
                req.vacancyText(),
                req.originalResumeText(),
                req.additionalPrompt(),
                req.preferences(),
                stageListener,
                (tpl, pre, session, toolsUsed, citations) -> {
                    String vac = guardrail.validateAndSanitizeData(req.vacancyText(), "vacancyText", true);
                    String res = guardrail.validateAndSanitizeData(req.originalResumeText(), "originalResumeText", true);
                    AiUserPreferences prefs = req.preferences() != null ? req.preferences() : AiUserPreferences.defaults();

                    String docLang = preprocessing.detectLanguage(res);
                    String langLabel = switch (docLang) {
                        case "ru" -> "Russian";
                        case "lt" -> "Lithuanian";
                        default -> "English";
                    };
                    StringBuilder ctx = new StringBuilder();
                    ctx.append("Required Output Language: ").append(langLabel)
                            .append(". Keep tailored_summary, added_bullets, modified_sections, and tailored_plain_text strictly in ")
                            .append(langLabel).append(".\n\n");
                    if (session.compressedSummary() != null && !session.compressedSummary().isBlank()) {
                        ctx.append("Prior Iteration Summary:\n").append(session.compressedSummary()).append("\n\n");
                    }
                    appendToolResult(tools.searchKnowledgeBase(req.strategy() + " " + vac, "ats_cv", 3), ctx, toolsUsed, citations);
                    appendToolResult(tools.getSkillDemandAnalytics(""), ctx, toolsUsed, citations);
                    String lowerPrompt = pre.normalizedAdditionalPrompt().toLowerCase();
                    if (lowerPrompt.contains("salary") || lowerPrompt.contains("market") || lowerPrompt.contains("benchmark")) {
                        appendToolResult(tools.getSalaryBenchmarks(), ctx, toolsUsed, citations);
                    }

                    return tpl.userPromptTemplate()
                            .replace("{{strategy}}", req.strategy())
                            .replace("{{preferences}}", prefs.summaryLine())
                            .replace("{{vacancy}}", vac)
                            .replace("{{resume}}", res)
                            .replace("{{context}}", ctx.toString().trim())
                            .replace("{{additional_prompt}}", pre.normalizedAdditionalPrompt());
                });
    }

    public AiTaskResponse runTailorLetter(UUID deviceId, AiTailorLetterRequest req, Consumer<String> stageListener) {
        return executeTask(
                deviceId,
                AiTaskType.COVER_LETTER,
                "cover_letter_tailor",
                req.sessionId(),
                req.vacancyId() != null ? req.vacancyId().toString() : req.templateStyle(),
                req.vacancyText(),
                req.resumeText(),
                req.additionalPrompt(),
                req.preferences(),
                stageListener,
                (tpl, pre, session, toolsUsed, citations) -> {
                    String vac = guardrail.validateAndSanitizeData(req.vacancyText(), "vacancyText", true);
                    String res = guardrail.validateAndSanitizeData(req.resumeText(), "resumeText", true);
                    String draft = guardrail.validateAndSanitizeData(req.currentDraftText(), "currentDraftText", false);
                    AiUserPreferences prefs = req.preferences() != null ? req.preferences() : AiUserPreferences.defaults();

                    String docLang = preprocessing.detectLanguage(!draft.isBlank() ? draft : (vac + " " + res));
                    String langLabel = switch (docLang) {
                        case "ru" -> "Russian";
                        case "lt" -> "Lithuanian";
                        default -> "English";
                    };
                    StringBuilder ctx = new StringBuilder();
                    ctx.append("Required Output Language: ").append(langLabel)
                            .append(". Write the cover letter strictly in ").append(langLabel).append(".\n\n");
                    appendToolResult(tools.searchKnowledgeBase(req.templateStyle() + " cover letter", "cover_letter", 3), ctx, toolsUsed, citations);
                    if (session.compressedSummary() != null && !session.compressedSummary().isBlank()) {
                        ctx.append("\n\nPrior Iteration Summary:\n").append(session.compressedSummary());
                    }
                    if (!draft.isBlank()) {
                        ctx.append("\n\nCurrent Draft to Refine:\n").append(draft);
                    }
                    return tpl.userPromptTemplate()
                            .replace("{{template_style}}", req.templateStyle())
                            .replace("{{preferences}}", prefs.summaryLine())
                            .replace("{{vacancy}}", vac)
                            .replace("{{resume}}", res)
                            .replace("{{context}}", ctx.toString().trim())
                            .replace("{{additional_prompt}}", pre.normalizedAdditionalPrompt());
                });
    }

    public AiTaskResponse runSelectorHelp(UUID deviceId, AiSelectorHelpRequest req, Consumer<String> stageListener) {
        return executeTask(
                deviceId,
                AiTaskType.SELECTOR_HELP,
                "selector_repair",
                req.sessionId(),
                req.platformCode(),
                req.domSnippet(),
                null,
                req.additionalPrompt(),
                req.preferences(),
                stageListener,
                (tpl, pre, session, toolsUsed, citations) -> {
                    String dom = guardrail.validateAndSanitizeDomSnippet(req.domSnippet());
                    AiUserPreferences prefs = req.preferences() != null ? req.preferences() : AiUserPreferences.defaults();

                    StringBuilder ctx = new StringBuilder();
                    ctx.append("Preferences: ").append(prefs.summaryLine()).append("\n\n");
                    if (session.compressedSummary() != null && !session.compressedSummary().isBlank()) {
                        ctx.append("Prior Iteration Summary:\n").append(session.compressedSummary()).append("\n\n");
                    }
                    appendToolResult(tools.lookupRegistrySelectors(req.platformCode()), ctx, toolsUsed, citations);
                    appendToolResult(tools.searchKnowledgeBase("css xpath selector " + req.platformCode(), "selectors", 3), ctx, toolsUsed, citations);

                    String failing = req.failingFields() != null ? String.join(", ", req.failingFields()) : "general";
                    String curSel = serializeQuietly(req.currentSelectors() != null ? req.currentSelectors() : Map.of());
                    return tpl.userPromptTemplate()
                            .replace("{{platform}}", req.platformCode())
                            .replace("{{failing_fields}}", failing)
                            .replace("{{current_selectors}}", curSel)
                            .replace("{{dom_snippet}}", dom)
                            .replace("{{context}}", ctx.toString().trim())
                            .replace("{{additional_prompt}}", pre.normalizedAdditionalPrompt());
                });
    }

    private static void appendToolResult(
            AiToolRegistry.ToolResult toolResult,
            StringBuilder ctx,
            List<String> toolsUsed,
            List<String> citations) {
        if (toolResult == null) {
            return;
        }
        if (!ctx.isEmpty()) {
            ctx.append("\n\n");
        }
        ctx.append(toolResult.contextBlock());
        toolsUsed.add(toolResult.toolName());
        citations.addAll(toolResult.citations());
    }

    private AiTaskResponse executeTask(
            UUID deviceId,
            AiTaskType taskType,
            String templateCode,
            UUID requestedSessionId,
            String targetRef,
            String primaryTextForLang,
            String groundingSourceText,
            String additionalPrompt,
            AiUserPreferences preferences,
            Consumer<String> stageListener,
            PromptAssembler assembler) {
        long startNs = System.nanoTime();
        try {
            rateLimiter.tryConsume(deviceId);
            emitStage(stageListener, "preprocessing");
            String cleanAdditional = guardrail.validateAndSanitizeAdditionalPrompt(additionalPrompt);
            AiPreprocessingService.PreprocessedInput pre =
                    preprocessing.preprocess(taskType, primaryTextForLang, cleanAdditional);

            emitStage(stageListener, "tools_and_rag");
            var coreSys = contextService.getTemplate("system_core");
            var taskTpl = contextService.getTemplate(templateCode);
            var session = contextService.ensureSessionAndLoadHistory(
                    deviceId, requestedSessionId, taskType, targetRef, preferences);

            List<String> toolsUsed = new ArrayList<>();
            List<String> citations = new ArrayList<>();
            String userPrompt = assembler.build(taskTpl, pre, session, toolsUsed, citations);

            String cacheKey = buildCacheKey(deviceId, requestedSessionId, templateCode, userPrompt, cleanAdditional);
            Cache cache = (requestedSessionId == null && cleanAdditional.isBlank() && cacheManager != null)
                    ? cacheManager.getCache(CacheNames.AI_RESPONSES)
                    : null;
            if (cache != null) {
                AiTaskResponse cached = cache.get(cacheKey, AiTaskResponse.class);
                if (cached != null) {
                    return cached;
                }
            }

            emitStage(stageListener, "generating");
            boolean expectJson = "json".equalsIgnoreCase(taskTpl.outputFormat())
                    || (preferences != null && "json".equalsIgnoreCase(preferences.responseFormat()));
            String fullSystem = coreSys.systemPrompt() + "\n\n" + taskTpl.systemPrompt();
            double temp = taskType == AiTaskType.COVER_LETTER ? 0.35 : 0.2;

            ModelRouter.RoutedCompletion routed = modelRouter.executeWithFallback(
                    taskType,
                    cleanAdditional,
                    new LlmRequest(fullSystem, session.recentTurns(), userPrompt, expectJson, temp));

            var post = postprocessing.postprocess(
                    taskType, routed.result().content(), expectJson, citations, groundingSourceText);
            int latencyMs = (int) Math.max(1L, (System.nanoTime() - startNs) / 1_000_000L);

            UUID callId = contextService.recordCall(
                    session.sessionId(),
                    deviceId,
                    taskType,
                    templateCode,
                    cleanAdditional,
                    pre.detectedLanguage(),
                    pre.detectedIntent(),
                    routed.result().providerName(),
                    routed.result().modelUsed(),
                    routed.fallbackUsed(),
                    post.formattedText(),
                    post.structuredOutput(),
                    post.verifiedCitations(),
                    toolsUsed,
                    routed.result().promptTokens(),
                    routed.result().completionTokens(),
                    routed.estimatedCostUsd(),
                    latencyMs);

            metrics.recordSuccess(
                    taskType.dbValue(),
                    routed.result().modelUsed(),
                    routed.result().promptTokens(),
                    routed.result().completionTokens(),
                    routed.estimatedCostUsd(),
                    latencyMs);

            log.info("AI task completed: task={}, model={}, fallback={}, tokens={}, latencyMs={}",
                    taskType.dbValue(),
                    routed.result().modelUsed(),
                    routed.fallbackUsed(),
                    routed.result().promptTokens() + routed.result().completionTokens(),
                    latencyMs);

            AiTaskResponse response = new AiTaskResponse(
                    callId,
                    session.sessionId(),
                    taskType.dbValue(),
                    templateCode,
                    routed.result().providerName(),
                    routed.result().modelUsed(),
                    routed.fallbackUsed(),
                    pre.detectedLanguage(),
                    pre.detectedIntent(),
                    post.formattedText(),
                    post.structuredOutput(),
                    post.verifiedCitations(),
                    toolsUsed,
                    routed.result().promptTokens(),
                    routed.result().completionTokens(),
                    routed.estimatedCostUsd(),
                    latencyMs);

            if (cache != null) {
                cache.put(cacheKey, response);
            }
            return response;
        } catch (RuntimeException ex) {
            metrics.recordError(taskType.dbValue(), ex.getClass().getSimpleName());
            throw ex;
        }
    }

    private static void emitStage(Consumer<String> listener, String stage) {
        if (listener != null) {
            listener.accept(stage);
        }
    }

    private String serializeQuietly(Object obj) {
        try {
            ObjectMapper om = mapperProvider.getIfAvailable(ObjectMapper::new);
            return om.writeValueAsString(obj);
        } catch (Exception ex) {
            return "{}";
        }
    }

    private static String buildCacheKey(
            UUID deviceId,
            UUID sessionId,
            String templateCode,
            String prompt,
            String additional) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            String raw = deviceId + "|" + sessionId + "|" + templateCode + "|" + prompt + "|" + additional;
            return HexFormat.of().formatHex(md.digest(raw.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            return templateCode + ":" + rawHashFallback(prompt);
        }
    }

    private static int rawHashFallback(String s) {
        return s != null ? s.hashCode() : 0;
    }

    @FunctionalInterface
    private interface PromptAssembler {
        String build(
                AiContextService.PromptTemplateRecord tpl,
                AiPreprocessingService.PreprocessedInput pre,
                AiContextService.SessionContext session,
                List<String> toolsUsed,
                List<String> citations);
    }
}
