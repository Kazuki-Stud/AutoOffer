package AutoOffer.ai.gateway;

import java.util.List;

public record LlmRequest(
        String systemPrompt,
        List<MessageTurn> history,
        String userPrompt,
        boolean expectJson,
        double temperature
) {
    public record MessageTurn(String role, String content) {}
}
