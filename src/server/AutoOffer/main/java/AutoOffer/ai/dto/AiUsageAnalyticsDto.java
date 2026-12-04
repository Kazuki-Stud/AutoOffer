package AutoOffer.ai.dto;

import java.math.BigDecimal;
import java.util.Map;

public record AiUsageAnalyticsDto(
        long totalCalls,
        double averageLatencyMs,
        long totalPromptTokens,
        long totalCompletionTokens,
        BigDecimal totalEstimatedCostUsd,
        long positiveFeedbackCount,
        long negativeFeedbackCount,
        Map<String, Long> callsByTask,
        Map<String, Long> callsByModel
) {}
