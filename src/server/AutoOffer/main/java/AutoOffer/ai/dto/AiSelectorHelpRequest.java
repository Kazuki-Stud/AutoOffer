package AutoOffer.ai.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.Map;
import java.util.UUID;

public record AiSelectorHelpRequest(
        UUID sessionId,
        @NotBlank @Size(max = 120) String platformCode,
        @Size(max = 20) List<@Size(max = 120) String> failingFields,
        Map<String, String> currentSelectors,
        @NotBlank @Size(max = 12000) String domSnippet,
        @Size(max = 1000) String additionalPrompt,
        @Valid AiUserPreferences preferences
) {}
