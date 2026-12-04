package AutoOffer.ai.dto;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record AiUserPreferences(
        @Pattern(regexp = "^(formal|balanced|concise)$") String formality,
        @Pattern(regexp = "^(short|medium|detailed)$") String responseLength,
        @Pattern(regexp = "^(junior|middle|senior|lead)$") String technicalLevel,
        @Size(max = 16) String language,
        @Pattern(regexp = "^(markdown|json|text)$") String responseFormat
) {
    public static AiUserPreferences defaults() {
        return new AiUserPreferences("formal", "medium", "middle", "en", "markdown");
    }

    public String summaryLine() {
        return String.format("formality=%s, length=%s, level=%s, language=%s, format=%s",
                formality != null ? formality : "formal",
                responseLength != null ? responseLength : "medium",
                technicalLevel != null ? technicalLevel : "middle",
                language != null ? language : "auto",
                responseFormat != null ? responseFormat : "markdown");
    }
}
