package AutoOffer.ai.dto;

public record AiPromptTemplateDto(
        String code,
        String name,
        String taskType,
        String outputFormat,
        int version
) {}
