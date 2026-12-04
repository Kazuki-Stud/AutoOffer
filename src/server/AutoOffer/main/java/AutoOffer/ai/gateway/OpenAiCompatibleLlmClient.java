package AutoOffer.ai.gateway;

import AutoOffer.ai.exception.AiProviderException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Component
public class OpenAiCompatibleLlmClient implements LlmGateway {

    private final RestClient restClient;
    private final ObjectMapper objectMapper;

    public OpenAiCompatibleLlmClient(
            ObjectProvider<RestClient.Builder> builderProvider,
            ObjectProvider<ObjectMapper> mapperProvider) {
        this.restClient = builderProvider.getIfAvailable(RestClient::builder).build();
        this.objectMapper = mapperProvider.getIfAvailable(ObjectMapper::new);
    }

    @Override
    public boolean supportsProvider(String providerName) {
        if (providerName == null) {
            return false;
        }
        String p = providerName.toLowerCase(Locale.ROOT);
        return "openai".equals(p) || "openrouter".equals(p) || "ollama".equals(p) || "local".equals(p);
    }

    @Override
    public LlmResult chat(LlmEndpointConfig config, LlmRequest request) {
        if (!config.hasUsableCredentials()) {
            throw new AiProviderException("LLM credentials are not configured for provider " + config.providerName());
        }
        String endpoint = resolveChatUrl(config);
        boolean isOllamaNative = endpoint.endsWith("/api/chat");

        List<Map<String, String>> messages = new ArrayList<>();
        messages.add(Map.of("role", "system", "content", request.systemPrompt()));
        if (request.history() != null) {
            for (LlmRequest.MessageTurn turn : request.history()) {
                messages.add(Map.of("role", turn.role(), "content", turn.content()));
            }
        }
        messages.add(Map.of("role", "user", "content", request.userPrompt()));

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", config.modelName());
        body.put("messages", messages);

        if (isOllamaNative) {
            body.put("stream", false);
            if (request.expectJson()) {
                body.put("format", "json");
            }
        } else {
            body.put("temperature", request.temperature());
            if (request.expectJson()) {
                body.put("response_format", Map.of("type", "json_object"));
            }
        }

        try {
            RestClient.RequestBodySpec spec = restClient.post()
                    .uri(endpoint)
                    .contentType(MediaType.APPLICATION_JSON);
            if (config.apiKey() != null && !config.apiKey().isBlank()) {
                spec = spec.header("Authorization", "Bearer " + config.apiKey().trim());
            }
            String rawJson = spec.body(body).retrieve().body(String.class);
            JsonNode root = objectMapper.readTree(rawJson);
            String content = isOllamaNative
                    ? root.path("message").path("content").asText("")
                    : root.path("choices").path(0).path("message").path("content").asText("");
            if (content == null || content.isBlank()) {
                throw new AiProviderException("Empty response from " + config.providerName());
            }
            int promptTokens = isOllamaNative
                    ? root.path("prompt_eval_count").asInt(0)
                    : root.path("usage").path("prompt_tokens").asInt(0);
            int completionTokens = isOllamaNative
                    ? root.path("eval_count").asInt(0)
                    : root.path("usage").path("completion_tokens").asInt(0);

            return new LlmResult(
                    config.providerName(),
                    config.modelName(),
                    content.trim(),
                    promptTokens,
                    completionTokens);
        } catch (AiProviderException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new AiProviderException("LLM call failed for " + config.providerName() + ": " + ex.getMessage(), ex);
        }
    }

    @Override
    public List<Double> embed(LlmEndpointConfig config, String embeddingModel, String embeddingUrl, String text) {
        if (embeddingUrl == null || embeddingUrl.isBlank() || config.apiKey() == null || config.apiKey().isBlank()) {
            return List.of();
        }
        try {
            Map<String, Object> body = Map.of("model", embeddingModel, "input", text);
            String rawJson = restClient.post()
                    .uri(embeddingUrl)
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("Authorization", "Bearer " + config.apiKey().trim())
                    .body(body)
                    .retrieve()
                    .body(String.class);
            JsonNode vecNode = objectMapper.readTree(rawJson).path("data").path(0).path("embedding");
            if (!vecNode.isArray()) {
                return List.of();
            }
            List<Double> vec = new ArrayList<>(vecNode.size());
            for (JsonNode n : vecNode) {
                vec.add(n.asDouble());
            }
            return vec;
        } catch (Exception ex) {
            throw new AiProviderException("Embedding call failed: " + ex.getMessage(), ex);
        }
    }

    private static String resolveChatUrl(LlmEndpointConfig config) {
        String url = config.url().trim().replaceAll("/+$", "");
        if (url.endsWith("/chat/completions") || url.endsWith("/api/chat")) {
            return url;
        }
        if (url.endsWith("/v1")) {
            return url + "/chat/completions";
        }
        return url + "/v1/chat/completions";
    }
}
