package AutoOffer.ai.dto;

import jakarta.validation.constraints.NotNull;

import java.util.UUID;

public record AiSessionResetRequest(@NotNull UUID sessionId) {}
