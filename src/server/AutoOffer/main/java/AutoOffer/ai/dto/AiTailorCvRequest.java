package AutoOffer.ai.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public record AiTailorCvRequest(
        UUID sessionId,
        UUID vacancyId,
        @NotBlank @Pattern(regexp = "^(add_same_skill_bullets|bridge_missing_skills|summary_and_keywords|conservative|assertive)$")
        String strategy,
        @NotBlank @Size(max = 12000) String vacancyText,
        @NotBlank @Size(max = 12000) String originalResumeText,
        @Size(max = 1000) String additionalPrompt,
        @Valid AiUserPreferences preferences
) {}
