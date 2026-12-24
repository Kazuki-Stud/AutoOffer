package AutoOffer.ai.pipeline;

import AutoOffer.ai.dto.AiTaskType;
import com.fasterxml.jackson.core.json.JsonReadFeature;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

@Service
public class AiPostprocessingService {

    private static final Pattern UNSAFE_SELECTOR_PATTERN = Pattern.compile(
            "(javascript:|vbscript:|data:|blob:|file:|https?://|<\\s*[a-z/!]"
                    + "|(?:^|[\\s\"'\\[;])on(?:abort|blur|change|click|dblclick|error|focus|input|keydown|keypress|keyup|load|mousedown|mousemove|mouseout|mouseover|mouseup|reset|resize|scroll|select|submit|unload|pointer\\w+|touch\\w+)\\s*="
                    + "|expression\\s*\\(|url\\s*\\(|@import|-moz-binding|behavior\\s*:|\\\\[0-9a-f]{2,6}|[\\x00-\\x1f\\x7f])",
            Pattern.CASE_INSENSITIVE);

    private static final List<String> TRACKED_TECH_TERMS = List.of(
            "Java", "Python", "TypeScript", "JavaScript", "PostgreSQL", "MySQL", "MongoDB",
            "Redis", "Docker", "Kubernetes", "Spring Boot", "React", "Vue", "Angular",
            "AWS", "Azure", "GCP", "Kafka", "RabbitMQ", "Terraform", "GraphQL", "Rust", "Golang"
    );

    private final ObjectMapper objectMapper;
    private final ObjectMapper lenientMapper;

    public AiPostprocessingService(ObjectProvider<ObjectMapper> mapperProvider) {
        this.objectMapper = mapperProvider.getIfAvailable(ObjectMapper::new);
        this.lenientMapper = this.objectMapper.copy()
                .configure(JsonReadFeature.ALLOW_UNESCAPED_CONTROL_CHARS.mappedFeature(), true)
                .configure(JsonReadFeature.ALLOW_BACKSLASH_ESCAPING_ANY_CHARACTER.mappedFeature(), true);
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
        return postprocess(null, rawContent, expectJson, collectedCitations, null);
    }

    public PostprocessedOutput postprocess(
            AiTaskType taskType,
            String rawContent,
            boolean expectJson,
            List<String> collectedCitations,
            String groundingSourceText) {
        String trimmed = rawContent == null ? "" : rawContent.trim();
        Map<String, Object> structured = null;
        String finalText = trimmed;

        if (expectJson) {
            String jsonSlice = extractJsonSlice(trimmed);
            try {
                Map<String, Object> parsed = parseJsonLenient(jsonSlice);
                structured = new LinkedHashMap<>(parsed);
                applyFactChecks(taskType, structured, groundingSourceText);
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

    private void applyFactChecks(
            AiTaskType taskType,
            Map<String, Object> structured,
            String groundingSourceText) {
        if (taskType == null || structured == null) {
            return;
        }
        switch (taskType) {
            case MATCH -> {
                Object scoreObj = structured.get("score");
                if (scoreObj instanceof Number n) {
                    int clamped = (int) Math.round(Math.max(0.0, Math.min(100.0, n.doubleValue())));
                    structured.put("score", clamped);
                }
            }
            case CV_TAILOR -> verifyCvGrounding(structured, groundingSourceText);
            case SELECTOR_HELP -> sanitizeSelectorProposals(structured);
            default -> { }
        }
    }

    private static void verifyCvGrounding(Map<String, Object> structured, String originalResume) {
        if (originalResume == null || originalResume.isBlank()) {
            return;
        }
        StringBuilder generatedAdditions = new StringBuilder();
        Object bulletsObj = structured.get("added_bullets");
        if (bulletsObj instanceof List<?> list) {
            for (Object item : list) {
                generatedAdditions.append(' ').append(item);
            }
        }
        Object summaryObj = structured.get("tailored_summary");
        if (summaryObj != null) {
            generatedAdditions.append(' ').append(summaryObj);
        }
        String additions = generatedAdditions.toString();
        if (additions.isBlank()) {
            return;
        }

        List<String> ungroundedTerms = new ArrayList<>();
        for (String term : TRACKED_TECH_TERMS) {
            Pattern boundary = Pattern.compile("(?<![A-Za-z0-9+#.])" + Pattern.quote(term) + "(?![A-Za-z0-9+#.])",
                    Pattern.CASE_INSENSITIVE);
            if (boundary.matcher(additions).find() && !boundary.matcher(originalResume).find()) {
                ungroundedTerms.add(term);
            }
        }
        structured.put("grounded", ungroundedTerms.isEmpty());
        if (!ungroundedTerms.isEmpty()) {
            structured.put("grounding_warnings", ungroundedTerms);
        }
    }

    private static void sanitizeSelectorProposals(Map<String, Object> structured) {
        Object proposalsObj = structured.get("proposals");
        if (!(proposalsObj instanceof List<?> rawList)) {
            return;
        }
        List<Object> safe = new ArrayList<>();
        int blocked = 0;
        for (Object item : rawList) {
            if (item instanceof Map<?, ?> map) {
                Object selObj = map.get("selector");
                String sel = selObj != null ? String.valueOf(selObj) : "";
                if (!sel.isBlank() && UNSAFE_SELECTOR_PATTERN.matcher(sel).find()) {
                    blocked++;
                    continue;
                }
            }
            safe.add(item);
        }
        if (blocked > 0) {
            structured.put("proposals", safe);
            structured.put("safety_filtered_count", blocked);
        }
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

    private Map<String, Object> parseJsonLenient(String jsonSlice) throws Exception {
        try {
            return lenientMapper.readValue(jsonSlice, new TypeReference<>() {});
        } catch (Exception first) {
            String repaired = escapeRawNewlinesInStrings(jsonSlice);
            return lenientMapper.readValue(repaired, new TypeReference<>() {});
        }
    }

    private static String escapeRawNewlinesInStrings(String json) {
        StringBuilder sb = new StringBuilder(json.length());
        boolean inString = false;
        boolean escaped = false;
        for (int i = 0; i < json.length(); i++) {
            char ch = json.charAt(i);
            if (escaped) {
                sb.append(ch);
                escaped = false;
                continue;
            }
            if (ch == '\\' && inString) {
                sb.append(ch);
                escaped = true;
                continue;
            }
            if (ch == '"') {
                inString = !inString;
                sb.append(ch);
                continue;
            }
            if (inString) {
                if (ch == '\n') {
                    sb.append("\\n");
                    continue;
                }
                if (ch == '\r') {
                    sb.append("\\r");
                    continue;
                }
                if (ch == '\t') {
                    sb.append("\\t");
                    continue;
                }
            }
            sb.append(ch);
        }
        return sb.toString();
    }
}
