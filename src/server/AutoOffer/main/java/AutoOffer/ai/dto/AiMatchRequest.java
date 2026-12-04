package AutoOffer.ai.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public record AiMatchRequest(
        UUID sessionId,
        UUID vacancyId,
        @Size(max = 255) String positionName,
        @NotBlank @Size(max = 12000) String vacancyText,
        @NotBlank @Size(max = 12000) String resumeText,
        @Size(max = 1000) String additionalPrompt,
        @Valid AiUserPreferences preferences
) {}
