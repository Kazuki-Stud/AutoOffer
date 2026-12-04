package AutoOffer.ai.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.ai")
public record AiProperties(
        boolean enabled,
        String primaryProvider,
        String primaryModel,
        String primaryUrl,
        String primaryApiKey,
        String fastProvider,
        String fastModel,
        String fastUrl,
        String fastApiKey,
        String fallbackProvider,
        String fallbackModel,
        String fallbackUrl,
        String fallbackApiKey,
        String embeddingModel,
        String embeddingUrl,
        int rateLimitPerMinute,
        int timeoutMs,
        int maxInputChars,
        int maxAdditionalPromptChars
) {}
