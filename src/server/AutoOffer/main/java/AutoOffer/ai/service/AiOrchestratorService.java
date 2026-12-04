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
                req.additionalPrompt(),
                req.preferences(),
                stageListener,
                (tpl, pre, session, toolsUsed, citations) -> {
                    String vac = guardrail.validateAndSanitizeData(req.vacancyText(), "vacancyText", true);
                    String res = guardrail.validateAndSanitizeData(req.resumeText(), "resumeText", true);
                    var marketTool = tools.getSkillDemandAnalytics(req.positionName());
                    var kbTool = tools.searchKnowledgeBase(vac, "matching", 3);
                    toolsUsed.add(marketTool.toolName());
                    toolsUsed.add(kbTool.toolName());
                    citations.addAll(marketTool.citations());
                    citations.addAll(kbTool.citations());

                    String context = marketTool.contextBlock() + "\n\n" + kbTool.contextBlock();
                    return tpl.userPromptTemplate()
                            .replace("{{vacancy}}", vac)
                            .replace("{{resume}}", res)
                            .replace("{{context}}", context)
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
                req.additionalPrompt(),
                req.preferences(),
                stageListener,
                (tpl, pre, session, toolsUsed, citations) -> {
                    String vac = guardrail.validateAndSanitizeData(req.vacancyText(), "vacancyText", true);
                    String res = guardrail.validateAndSanitizeData(req.originalResumeText(), "originalResumeText", true);
                    var kbTool = tools.searchKnowledgeBase(req.strategy() + " " + vac, "ats_cv", 3);
                    var marketTool = tools.getSkillDemandAnalytics("");
                    toolsUsed.add(kbTool.toolName());
                    toolsUsed.add(marketTool.toolName());
                    citations.addAll(kbTool.citations());
                    citations.addAll(marketTool.citations());

                    AiUserPreferences prefs = req.preferences() != null ? req.preferences() : AiUserPreferences.defaults();
                    String context = kbTool.contextBlock() + "\n\n" + marketTool.contextBlock();
                    if (session.compressedSummary() != null && !session.compressedSummary().isBlank()) {
                        context = "Prior Iteration Summary:\n" + session.compressedSummary() + "\n\n" + context;
                    }
                    return tpl.userPromptTemplate()
                            .replace("{{strategy}}", req.strategy())
                            .replace("{{preferences}}", prefs.summaryLine())
                            .replace("{{vacancy}}", vac)
                            .replace("{{resume}}", res)
                            .replace("{{context}}", context)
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
                req.additionalPrompt(),
                req.preferences(),
                stageListener,
                (tpl, pre, session, toolsUsed, citations) -> {
                    String vac = guardrail.validateAndSanitizeData(req.vacancyText(), "vacancyText", true);
                    String res = guardrail.validateAndSanitizeData(req.resumeText(), "resumeText", true);
                    String draft = guardrail.validateAndSanitizeData(req.currentDraftText(), "currentDraftText", false);
                    var kbTool = tools.searchKnowledgeBase(req.templateStyle() + " cover letter", "cover_letter", 3);
                    toolsUsed.add(kbTool.toolName());
                    citations.addAll(kbTool.citations());

                    AiUserPreferences prefs = req.preferences() != null ? req.preferences() : AiUserPreferences.defaults();
                    StringBuilder ctx = new StringBuilder(kbTool.contextBlock());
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
                            .replace("{{context}}", ctx.toString())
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
                req.additionalPrompt(),
                req.preferences(),
                stageListener,
                (tpl, pre, session, toolsUsed, citations) -> {
                    String dom = guardrail.validateAndSanitizeDomSnippet(req.domSnippet());
                    var regTool = tools.lookupRegistrySelectors(req.platformCode());
                    var kbTool = tools.searchKnowledgeBase("css xpath selector " + req.platformCode(), "selectors", 3);
                    toolsUsed.add(regTool.toolName());
                    toolsUsed.add(kbTool.toolName());
                    citations.addAll(regTool.citations());
                    citations.addAll(kbTool.citations());

                    String failing = req.failingFields() != null ? String.join(", ", req.failingFields()) : "general";
                    String curSel = serializeQuietly(req.currentSelectors() != null ? req.currentSelectors() : Map.of());
                    return tpl.userPromptTemplate()
                            .replace("{{platform}}", req.platformCode())
                            .replace("{{failing_fields}}", failing)
                            .replace("{{current_selectors}}", curSel)
                            .replace("{{dom_snippet}}", dom)
                            .replace("{{context}}", regTool.contextBlock() + "\n\n" + kbTool.contextBlock())
                            .replace("{{additional_prompt}}", pre.normalizedAdditionalPrompt());
                });
    }

    private AiTaskResponse executeTask(
            UUID deviceId,
            AiTaskType taskType,
            String templateCode,
            UUID requestedSessionId,
            String targetRef,
            String primaryTextForLang,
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

            var post = postprocessing.postprocess(routed.result().content(), expectJson, citations);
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
