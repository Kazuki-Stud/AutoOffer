package AutoOffer.ai.gateway;

public record LlmResult(
        String providerName,
        String modelUsed,
        String content,
        int promptTokens,
        int completionTokens
) {}
