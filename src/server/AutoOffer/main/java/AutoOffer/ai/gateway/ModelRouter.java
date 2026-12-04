package AutoOffer.ai.gateway;

import AutoOffer.ai.config.AiProperties;
import AutoOffer.ai.dto.AiTaskType;
import AutoOffer.ai.exception.AiProviderException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Slf4j
public class ModelRouter {

    private record ModelPricing(double inputPer1M, double outputPer1M) {}

    private static final Map<String, ModelPricing> PRICING = Map.of(
            "gpt-4o-mini", new ModelPricing(0.15, 0.60),
            "gpt-4o", new ModelPricing(2.50, 10.00),
            "gpt-4.1-mini", new ModelPricing(0.40, 1.60),
            "gpt-4.1", new ModelPricing(2.00, 8.00),
            "gemini-2.5-flash-lite", new ModelPricing(0.10, 0.40),
            "gemini-2.5-flash", new ModelPricing(0.15, 0.60),
            "gemini-2.5-pro", new ModelPricing(1.25, 10.00)
    );

    private final AiProperties props;
    private final List<LlmGateway> gateways;

    public record RoutedCompletion(
            LlmResult result,
            boolean fallbackUsed,
            BigDecimal estimatedCostUsd
    ) {}

    public LlmEndpointConfig selectTargetConfig(AiTaskType taskType, String additionalPrompt) {
        boolean useFast = switch (taskType) {
            case COMPRESS -> true;
            case SELECTOR_HELP -> additionalPrompt == null || additionalPrompt.isBlank();
            case MATCH, CV_TAILOR, COVER_LETTER -> false;
            default -> false;
        };

        if (useFast && props.fastModel() != null && !props.fastModel().isBlank()) {
            String key = (props.fastApiKey() != null && !props.fastApiKey().isBlank())
                    ? props.fastApiKey()
                    : props.primaryApiKey();
            return new LlmEndpointConfig(props.fastProvider(), props.fastModel(), props.fastUrl(), key);
        }
        return new LlmEndpointConfig(
                props.primaryProvider(), props.primaryModel(), props.primaryUrl(), props.primaryApiKey());
    }

    public RoutedCompletion executeWithFallback(AiTaskType taskType, String additionalPrompt, LlmRequest request) {
        if (!props.enabled()) {
            throw new AiProviderException("Server AI orchestrator is disabled");
        }
        List<LlmEndpointConfig> chain = new ArrayList<>();
        chain.add(selectTargetConfig(taskType, additionalPrompt));

        LlmEndpointConfig fallback = new LlmEndpointConfig(
                props.fallbackProvider(), props.fallbackModel(), props.fallbackUrl(), props.fallbackApiKey());
        if (fallback.hasUsableCredentials() && !sameEndpoint(chain.get(0), fallback)) {
            chain.add(fallback);
        }

        AiProviderException lastError = null;
        for (int i = 0; i < chain.size(); i++) {
            LlmEndpointConfig cfg = chain.get(i);
            if (!cfg.hasUsableCredentials()) {
                lastError = new AiProviderException("Missing credentials for " + cfg.providerName());
                continue;
            }
            LlmGateway gateway = findGateway(cfg.providerName());
            try {
                LlmResult res = callWithSingleRetry(gateway, cfg, request);
                BigDecimal cost = estimateCost(res.modelUsed(), res.promptTokens(), res.completionTokens());
                return new RoutedCompletion(res, i > 0, cost);
            } catch (AiProviderException ex) {
                lastError = ex;
                log.warn("LLM provider {} ({}) failed; attempting fallback if available: {}",
                        cfg.providerName(), cfg.modelName(), ex.getMessage());
            }
        }

        throw lastError != null ? lastError
                : new AiProviderException("No configured LLM provider succeeded");
    }

    public List<Double> embed(String text) {
        LlmEndpointConfig primary = new LlmEndpointConfig(
                props.primaryProvider(), props.primaryModel(), props.primaryUrl(), props.primaryApiKey());
        if (!primary.hasUsableCredentials()) {
            return List.of();
        }
        LlmGateway gateway = findGateway(primary.providerName());
        return gateway.embed(primary, props.embeddingModel(), props.embeddingUrl(), text);
    }

    public BigDecimal estimateCost(String modelUsed, int promptTokens, int completionTokens) {
        if (modelUsed == null) {
            return BigDecimal.ZERO;
        }
        ModelPricing pricing = PRICING.get(modelUsed.toLowerCase(Locale.ROOT));
        if (pricing == null) {
            return BigDecimal.ZERO;
        }
        double cost = (promptTokens / 1_000_000.0) * pricing.inputPer1M()
                + (completionTokens / 1_000_000.0) * pricing.outputPer1M();
        return BigDecimal.valueOf(cost).setScale(6, RoundingMode.HALF_UP);
    }

    private LlmResult callWithSingleRetry(LlmGateway gateway, LlmEndpointConfig cfg, LlmRequest request) {
        try {
            return gateway.chat(cfg, request);
        } catch (AiProviderException firstErr) {
            String msg = firstErr.getMessage() != null ? firstErr.getMessage() : "";
            if (msg.contains("429") || msg.contains("503") || msg.contains("502") || msg.contains("timeout")) {
                try {
                    Thread.sleep(250L);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                }
                return gateway.chat(cfg, request);
            }
            throw firstErr;
        }
    }

    private LlmGateway findGateway(String providerName) {
        return gateways.stream()
                .filter(g -> g.supportsProvider(providerName))
                .findFirst()
                .orElseThrow(() -> new AiProviderException("Unsupported LLM provider: " + providerName));
    }

    private static boolean sameEndpoint(LlmEndpointConfig a, LlmEndpointConfig b) {
        return String.valueOf(a.providerName()).equalsIgnoreCase(String.valueOf(b.providerName()))
                && String.valueOf(a.modelName()).equalsIgnoreCase(String.valueOf(b.modelName()));
    }
}
