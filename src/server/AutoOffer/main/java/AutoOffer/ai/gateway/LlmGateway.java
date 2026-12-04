package AutoOffer.ai.gateway;

import java.util.List;

public interface LlmGateway {
    boolean supportsProvider(String providerName);

    LlmResult chat(LlmEndpointConfig config, LlmRequest request);

    List<Double> embed(LlmEndpointConfig config, String embeddingModel, String embeddingUrl, String text);
}
