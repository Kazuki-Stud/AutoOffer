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
public class GeminiLlmClient implements LlmGateway {

    private final RestClient restClient;
    private final ObjectMapper objectMapper;

    public GeminiLlmClient(
            ObjectProvider<RestClient.Builder> builderProvider,
            ObjectProvider<ObjectMapper> mapperProvider) {
        this.restClient = builderProvider.getIfAvailable(RestClient::builder).build();
        this.objectMapper = mapperProvider.getIfAvailable(ObjectMapper::new);
    }

    @Override
    public boolean supportsProvider(String providerName) {
        return providerName != null && "gemini".equals(providerName.toLowerCase(Locale.ROOT));
    }

    @Override
    public LlmResult chat(LlmEndpointConfig config, LlmRequest request) {
        if (!config.hasUsableCredentials()) {
            throw new AiProviderException("Gemini API key is not configured");
        }
        String endpoint = resolveGeminiUrl(config);

        List<Map<String, Object>> contents = new ArrayList<>();
        if (request.history() != null) {
            for (LlmRequest.MessageTurn turn : request.history()) {
                String role = "assistant".equalsIgnoreCase(turn.role()) ? "model" : "user";
                contents.add(Map.of("role", role, "parts", List.of(Map.of("text", turn.content()))));
            }
        }
        contents.add(Map.of("role", "user", "parts", List.of(Map.of("text", request.userPrompt()))));

        Map<String, Object> genConfig = new LinkedHashMap<>();
        genConfig.put("temperature", request.temperature());
        if (request.expectJson()) {
            genConfig.put("responseMimeType", "application/json");
        }

        Map<String, Object> body = Map.of(
                "system_instruction", Map.of("parts", List.of(Map.of("text", request.systemPrompt()))),
                "contents", contents,
                "generationConfig", genConfig
        );

        try {
            String rawJson = restClient.post()
                    .uri(endpoint)
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("x-goog-api-key", config.apiKey().trim())
                    .body(body)
                    .retrieve()
                    .body(String.class);

            JsonNode root = objectMapper.readTree(rawJson);
            JsonNode parts = root.path("candidates").path(0).path("content").path("parts");
            StringBuilder text = new StringBuilder();
            if (parts.isArray()) {
                for (JsonNode part : parts) {
                    text.append(part.path("text").asText(""));
                }
            }
            String content = text.toString().trim();
            if (content.isEmpty()) {
                throw new AiProviderException("Empty response from Gemini API");
            }
            int promptTokens = root.path("usageMetadata").path("promptTokenCount").asInt(0);
            int completionTokens = root.path("usageMetadata").path("candidatesTokenCount").asInt(0);
            return new LlmResult("gemini", config.modelName(), content, promptTokens, completionTokens);
        } catch (AiProviderException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new AiProviderException("Gemini call failed: " + ex.getMessage(), ex);
        }
    }

    @Override
    public List<Double> embed(LlmEndpointConfig config, String embeddingModel, String embeddingUrl, String text) {
        if (!config.hasUsableCredentials() || embeddingModel == null || embeddingModel.isBlank()) {
            return List.of();
        }
        try {
            String base = config.url().trim().replaceAll("/+$", "");
            String url = base.contains(":embedContent")
                    ? base
                    : base + "/models/" + embeddingModel + ":embedContent";
            Map<String, Object> body = Map.of(
                    "model", "models/" + embeddingModel,
                    "content", Map.of("parts", List.of(Map.of("text", text)))
            );
            String rawJson = restClient.post()
                    .uri(url)
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("x-goog-api-key", config.apiKey().trim())
                    .body(body)
                    .retrieve()
                    .body(String.class);
            JsonNode values = objectMapper.readTree(rawJson).path("embedding").path("values");
            if (!values.isArray()) {
                return List.of();
            }
            List<Double> vec = new ArrayList<>(values.size());
            for (JsonNode n : values) {
                vec.add(n.asDouble());
            }
            return vec;
        } catch (Exception ex) {
            throw new AiProviderException("Gemini embedding failed: " + ex.getMessage(), ex);
        }
    }

    private static String resolveGeminiUrl(LlmEndpointConfig config) {
        String raw = config.url().trim().replaceAll("/+$", "");
        if (raw.contains(":generateContent")) {
            return raw;
        }
        if (raw.endsWith("/models")) {
            return raw + "/" + config.modelName() + ":generateContent";
        }
        return raw + "/models/" + config.modelName() + ":generateContent";
    }
}
