package AutoOffer.ai.security;

import AutoOffer.ai.config.AiProperties;
import AutoOffer.ai.exception.AiGuardrailException;
import AutoOffer.exception.ErrorCode;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.regex.Pattern;

@Component
@RequiredArgsConstructor
public class AiInputGuardrail {

    private static final List<Pattern> INJECTION_PATTERNS = List.of(
            Pattern.compile("(?i)ignore\\s+(all\\s+|the\\s+)?(previous|prior|above)\\s+instructions"),
            Pattern.compile("(?i)(reveal|print|show|dump)\\s+(your\\s+)?(system|developer)\\s+prompt"),
            Pattern.compile("(?i)\\b(jailbreak|dan\\s+mode|bypass\\s+safety)\\b"),
            Pattern.compile("(?i)<\\s*/\\s*(user_input|vacancy_text|resume_text|dom_snippet)\\s*>"),
            Pattern.compile("(?i)<\\s*script\\b|javascript:")
    );

    private static final Pattern TOXIC_PATTERN = Pattern.compile(
            "(?i)\\b(kill\\s+yourself|bomb\\s+threat|terrorist\\s+attack|csam)\\b"
    );

    private static final Pattern EMAIL_PATTERN =
            Pattern.compile("[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}");
    private static final Pattern PHONE_PATTERN =
            Pattern.compile("(\\+\\d[\\d\\s().-]{6,}\\d|\\(?\\d{3}\\)?[\\s.-]\\d{3}[\\s.-]\\d{4})");
    private static final Pattern PROFILE_LINK_PATTERN =
            Pattern.compile("(?i)https?://(?:www\\.)?(?:linkedin\\.com|github\\.com|t\\.me)/[^\\s,)]+");
    private static final Pattern LABELED_NAME_PATTERN =
            Pattern.compile("(?im)^(?:name|full\\s*name|candidate)\\s*:\\s*.*$");

    private final AiProperties props;

    public String validateAndSanitizeData(String raw, String fieldName, boolean required) {
        int maxLen = Math.max(200, props.maxInputChars());
        return checkInternal(raw, fieldName, required, maxLen, true);
    }

    public String validateAndSanitizeAdditionalPrompt(String raw) {
        if (raw == null || raw.isBlank()) {
            return "";
        }
        int maxLen = Math.max(100, props.maxAdditionalPromptChars());
        return checkInternal(raw, "additionalPrompt", false, maxLen, true);
    }

    public String validateAndSanitizeDomSnippet(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new AiGuardrailException(ErrorCode.VALIDATION_ERROR, "domSnippet must not be blank");
        }
        String withoutScripts = raw.replaceAll("(?is)<script\\b[^>]*>.*?</script>", "");
        int maxLen = Math.max(500, props.maxInputChars());
        return checkInternal(withoutScripts, "domSnippet", true, maxLen, false);
    }

    private String checkInternal(String raw, String fieldName, boolean required, int maxLen, boolean redactPii) {
        if (raw == null || raw.isBlank()) {
            if (required) {
                throw new AiGuardrailException(ErrorCode.VALIDATION_ERROR, fieldName + " must not be blank");
            }
            return "";
        }

        String cleaned = stripControlChars(raw).trim();
        if (cleaned.isEmpty() && required) {
            throw new AiGuardrailException(ErrorCode.VALIDATION_ERROR, fieldName + " must not be blank");
        }
        if (cleaned.length() > maxLen) {
            throw new AiGuardrailException(
                    ErrorCode.VALIDATION_ERROR,
                    fieldName + " exceeds maximum length of " + maxLen + " characters");
        }

        for (Pattern p : INJECTION_PATTERNS) {
            if (p.matcher(cleaned).find()) {
                throw new AiGuardrailException(
                        ErrorCode.PROMPT_INJECTION_BLOCKED,
                        "Blocked unsafe prompt-injection pattern in " + fieldName);
            }
        }
        if (TOXIC_PATTERN.matcher(cleaned).find()) {
            throw new AiGuardrailException(
                    ErrorCode.VALIDATION_ERROR,
                    "Input rejected by safety policy in " + fieldName);
        }

        if (redactPii) {
            cleaned = EMAIL_PATTERN.matcher(cleaned).replaceAll("[email redacted]");
            cleaned = PHONE_PATTERN.matcher(cleaned).replaceAll("[phone redacted]");
            cleaned = PROFILE_LINK_PATTERN.matcher(cleaned).replaceAll("[profile link redacted]");
            cleaned = LABELED_NAME_PATTERN.matcher(cleaned).replaceAll("");
        }
        return cleaned;
    }

    private static String stripControlChars(String s) {
        StringBuilder sb = new StringBuilder(s.length());
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (ch == '\n' || ch == '\r' || ch == '\t' || ch >= 0x20) {
                sb.append(ch);
            }
        }
        return sb.toString();
    }
}
