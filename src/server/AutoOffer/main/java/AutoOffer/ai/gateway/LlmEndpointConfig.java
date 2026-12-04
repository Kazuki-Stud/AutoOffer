package AutoOffer.ai.gateway;

public record LlmEndpointConfig(
        String providerName,
        String modelName,
        String url,
        String apiKey
) {
    public boolean hasUsableCredentials() {
        if (providerName == null || url == null || url.isBlank() || modelName == null || modelName.isBlank()) {
            return false;
        }
        if ("ollama".equalsIgnoreCase(providerName) || "local".equalsIgnoreCase(providerName)) {
            return true;
        }
        return apiKey != null && !apiKey.isBlank();
    }
}
