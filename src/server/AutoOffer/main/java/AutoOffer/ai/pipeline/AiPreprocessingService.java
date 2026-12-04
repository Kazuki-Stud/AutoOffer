package AutoOffer.ai.pipeline;

import AutoOffer.ai.dto.AiTaskType;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class AiPreprocessingService {

    private static final Pattern CYRILLIC_PATTERN = Pattern.compile("[\\u0400-\\u04FF]");
    private static final Pattern LITHUANIAN_PATTERN = Pattern.compile("[ąčęėįšųūžĄČĘĖĮŠŲŪŽ]");

    private static final Map<String, String> TECH_TYPO_MAP = new LinkedHashMap<>();

    static {
        TECH_TYPO_MAP.put("kubernets", "Kubernetes");
        TECH_TYPO_MAP.put("kuberneties", "Kubernetes");
        TECH_TYPO_MAP.put("postgress", "PostgreSQL");
        TECH_TYPO_MAP.put("postgre", "PostgreSQL");
        TECH_TYPO_MAP.put("typesript", "TypeScript");
        TECH_TYPO_MAP.put("javscript", "JavaScript");
        TECH_TYPO_MAP.put("javascritp", "JavaScript");
        TECH_TYPO_MAP.put("dockr", "Docker");
        TECH_TYPO_MAP.put("sprng", "Spring");
        TECH_TYPO_MAP.put("pythn", "Python");
    }

    public record PreprocessedInput(
            String detectedLanguage,
            String detectedIntent,
            String normalizedAdditionalPrompt
    ) {}

    public PreprocessedInput preprocess(AiTaskType taskType, String primaryText, String additionalPrompt) {
        String combined = (primaryText != null ? primaryText : "") + " "
                + (additionalPrompt != null ? additionalPrompt : "");
        String language = detectLanguage(combined);
        String intent = classifyIntent(taskType, additionalPrompt);
        String normalizedPrompt = normalizeTypos(additionalPrompt);
        return new PreprocessedInput(language, intent, normalizedPrompt);
    }

    public String detectLanguage(String text) {
        if (text == null || text.isBlank()) {
            return "en";
        }
        if (CYRILLIC_PATTERN.matcher(text).find()) {
            return "ru";
        }
        if (LITHUANIAN_PATTERN.matcher(text).find()) {
            return "lt";
        }
        return "en";
    }

    public String classifyIntent(AiTaskType taskType, String additionalPrompt) {
        String lower = additionalPrompt == null ? "" : additionalPrompt.toLowerCase();
        return switch (taskType) {
            case MATCH -> lower.contains("salary") || lower.contains("market")
                    ? "MATCH_WITH_MARKET_CONTEXT"
                    : "VACANCY_RESUME_MATCH";
            case CV_TAILOR -> lower.contains("bullet")
                    ? "CV_BULLET_ENHANCEMENT"
                    : "CV_TAILORING";
            case COVER_LETTER -> lower.contains("short") || lower.contains("concise")
                    ? "COVER_LETTER_REFINEMENT"
                    : "COVER_LETTER_GENERATION";
            case SELECTOR_HELP -> lower.contains("form") || lower.contains("field")
                    ? "FORM_FIELD_MAPPING"
                    : "SCRAPING_SELECTOR_REPAIR";
            case COMPRESS -> "SESSION_COMPRESSION";
            default -> "GENERAL_TASK";
        };
    }

    public String normalizeTypos(String text) {
        if (text == null || text.isBlank()) {
            return "";
        }
        String out = text;
        for (Map.Entry<String, String> entry : TECH_TYPO_MAP.entrySet()) {
            Pattern p = Pattern.compile("\\b" + Pattern.quote(entry.getKey()) + "\\b", Pattern.CASE_INSENSITIVE);
            out = p.matcher(out).replaceAll(Matcher.quoteReplacement(entry.getValue()));
        }
        return out;
    }
}
