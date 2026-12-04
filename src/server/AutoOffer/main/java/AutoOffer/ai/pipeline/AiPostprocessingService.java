package AutoOffer.ai.pipeline;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class AiPostprocessingService {

    private final ObjectMapper objectMapper;

    public AiPostprocessingService(ObjectProvider<ObjectMapper> mapperProvider) {
        this.objectMapper = mapperProvider.getIfAvailable(ObjectMapper::new);
    }

    public record PostprocessedOutput(
            String formattedText,
            Map<String, Object> structuredOutput,
            List<String> verifiedCitations
    ) {}

    public PostprocessedOutput postprocess(
            String rawContent,
            boolean expectJson,
            List<String> collectedCitations) {
        String trimmed = rawContent == null ? "" : rawContent.trim();
        Map<String, Object> structured = null;
        String finalText = trimmed;

        if (expectJson) {
            String jsonSlice = extractJsonSlice(trimmed);
            try {
                structured = objectMapper.readValue(jsonSlice, new TypeReference<>() {});
                finalText = objectMapper.writerWithDefaultPrettyPrinter().writeValueAsString(structured);
            } catch (Exception ignored) {
                structured = Map.of("raw", trimmed);
            }
        }

        Set<String> uniqueCitations = new LinkedHashSet<>();
        if (collectedCitations != null) {
            for (String c : collectedCitations) {
                if (c != null && !c.isBlank()) {
                    uniqueCitations.add(c);
                }
            }
        }
        return new PostprocessedOutput(finalText, structured, new ArrayList<>(uniqueCitations));
    }

    public static String extractJsonSlice(String raw) {
        String trimmed = raw == null ? "" : raw.trim();
        if (trimmed.startsWith("```")) {
            int firstNl = trimmed.indexOf('\n');
            int lastFence = trimmed.lastIndexOf("```");
            if (firstNl != -1 && lastFence > firstNl) {
                trimmed = trimmed.substring(firstNl + 1, lastFence).trim();
            }
        }
        int firstBrace = trimmed.indexOf('{');
        int lastBrace = trimmed.lastIndexOf('}');
        if (firstBrace != -1 && lastBrace > firstBrace) {
            return trimmed.substring(firstBrace, lastBrace + 1);
        }
        return trimmed;
    }
}
