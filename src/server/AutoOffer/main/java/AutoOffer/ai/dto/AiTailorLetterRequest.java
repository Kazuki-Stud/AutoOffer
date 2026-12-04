package AutoOffer.ai.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public record AiTailorLetterRequest(
        UUID sessionId,
        UUID vacancyId,
        @NotBlank @Pattern(regexp = "^(formal_corporate|concise_startup|technical_impact)$")
        String templateStyle,
        @NotBlank @Size(max = 12000) String vacancyText,
        @NotBlank @Size(max = 12000) String resumeText,
        @Size(max = 6000) String currentDraftText,
        @Size(max = 1000) String additionalPrompt,
        @Valid AiUserPreferences preferences
) {}
