package AutoOffer.ai.dto;

import java.io.Serial;
import java.io.Serializable;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public record AiTaskResponse(
        UUID callId,
        UUID sessionId,
        String taskType,
        String templateCode,
        String providerName,
        String modelUsed,
        boolean fallbackUsed,
        String detectedLanguage,
        String detectedIntent,
        String responseText,
        Map<String, Object> structuredOutput,
        List<String> citations,
        List<String> toolsUsed,
        int promptTokens,
        int completionTokens,
        BigDecimal estimatedCostUsd,
        int latencyMs
) implements Serializable {
    @Serial
    private static final long serialVersionUID = 1L;
}
