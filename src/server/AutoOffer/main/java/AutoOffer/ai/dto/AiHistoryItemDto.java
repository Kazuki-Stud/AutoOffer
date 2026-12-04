package AutoOffer.ai.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public record AiHistoryItemDto(
        UUID id,
        UUID sessionId,
        String taskType,
        String templateCode,
        String userAdditionalPrompt,
        String detectedLanguage,
        String detectedIntent,
        String providerName,
        String modelUsed,
        boolean fallbackUsed,
        String responseText,
        Map<String, Object> structuredOutput,
        List<String> citations,
        List<String> toolsUsed,
        int promptTokens,
        int completionTokens,
        BigDecimal estimatedCostUsd,
        int latencyMs,
        Integer feedbackRating,
        String feedbackNote,
        OffsetDateTime createdAt
) {}
