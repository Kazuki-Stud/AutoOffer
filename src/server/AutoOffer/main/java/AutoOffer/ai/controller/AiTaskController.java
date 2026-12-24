package AutoOffer.ai.controller;

import AutoOffer.ai.dto.AiFeedbackRequest;
import AutoOffer.ai.dto.AiHistoryItemDto;
import AutoOffer.ai.dto.AiMatchRequest;
import AutoOffer.ai.dto.AiPromptTemplateDto;
import AutoOffer.ai.dto.AiSelectorHelpRequest;
import AutoOffer.ai.dto.AiSessionResetRequest;
import AutoOffer.ai.dto.AiTailorCvRequest;
import AutoOffer.ai.dto.AiTailorLetterRequest;
import AutoOffer.ai.dto.AiTaskResponse;
import AutoOffer.ai.dto.AiUsageAnalyticsDto;
import AutoOffer.ai.metrics.AiMetricsService;
import AutoOffer.ai.pipeline.AiContextService;
import AutoOffer.ai.service.AiOrchestratorService;
import AutoOffer.exception.ErrorResponseBody;
import AutoOffer.security.DevicePrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@Validated
@RequestMapping("/api/ai")
@Tag(name = "AI Task Orchestrator", description = "Task-specific AI workflows: match, CV/letter tailoring, selector help & AI call history")
@RequiredArgsConstructor
public class AiTaskController {

    private final AiOrchestratorService orchestrator;
    private final AiContextService contextService;
    private final AiMetricsService metrics;

    @GetMapping(value = "/templates", produces = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "List active AI prompt templates")
    @ApiResponse(responseCode = "200", description = "Prompt templates list")
    public ResponseEntity<List<AiPromptTemplateDto>> templates() {
        return ResponseEntity.ok(contextService.listTemplates());
    }

    @PostMapping(value = "/match", produces = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Run vacancy-resume semantic & market-weighted match analysis")
    @SecurityRequirement(name = "bearerAuth")
    @SecurityRequirement(name = "deviceIdHeader")
    @ApiResponse(responseCode = "200", description = "Match analysis completed")
    @ApiResponse(responseCode = "400", description = "Validation or guardrail rejection",
            content = @Content(schema = @Schema(implementation = ErrorResponseBody.class)))
    @ApiResponse(responseCode = "429", description = "Rate limit exceeded",
            content = @Content(schema = @Schema(implementation = ErrorResponseBody.class)))
    @ApiResponse(responseCode = "503", description = "LLM provider unavailable",
            content = @Content(schema = @Schema(implementation = ErrorResponseBody.class)))
    public ResponseEntity<AiTaskResponse> match(
            @AuthenticationPrincipal DevicePrincipal device,
            @Valid @RequestBody AiMatchRequest req) {
        return ResponseEntity.ok(orchestrator.runMatch(device.deviceId(), req, null));
    }

    @PostMapping(value = "/tailor-cv", produces = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Tailor sanitized resume text for a vacancy using selected strategy and user instructions")
    @SecurityRequirement(name = "bearerAuth")
    @SecurityRequirement(name = "deviceIdHeader")
    @ApiResponse(responseCode = "200", description = "CV tailoring plan & text generated")
    @ApiResponse(responseCode = "400", description = "Validation or guardrail rejection",
            content = @Content(schema = @Schema(implementation = ErrorResponseBody.class)))
    @ApiResponse(responseCode = "429", description = "Rate limit exceeded",
            content = @Content(schema = @Schema(implementation = ErrorResponseBody.class)))
    public ResponseEntity<AiTaskResponse> tailorCv(
            @AuthenticationPrincipal DevicePrincipal device,
            @Valid @RequestBody AiTailorCvRequest req) {
        return ResponseEntity.ok(orchestrator.runTailorCv(device.deviceId(), req, null));
    }

    @PostMapping(value = "/tailor-letter", produces = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Generate or refine a tailored cover letter from template style and user instructions")
    @SecurityRequirement(name = "bearerAuth")
    @SecurityRequirement(name = "deviceIdHeader")
    @ApiResponse(responseCode = "200", description = "Cover letter tailored")
    @ApiResponse(responseCode = "400", description = "Validation or guardrail rejection",
            content = @Content(schema = @Schema(implementation = ErrorResponseBody.class)))
    public ResponseEntity<AiTaskResponse> tailorLetter(
            @AuthenticationPrincipal DevicePrincipal device,
            @Valid @RequestBody AiTailorLetterRequest req) {
        return ResponseEntity.ok(orchestrator.runTailorLetter(device.deviceId(), req, null));
    }

    @PostMapping(value = "/selector-help", produces = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Diagnose broken selectors or unmapped application form fields from sanitized DOM snippet")
    @SecurityRequirement(name = "bearerAuth")
    @SecurityRequirement(name = "deviceIdHeader")
    @ApiResponse(responseCode = "200", description = "Selector repair proposals generated")
    @ApiResponse(responseCode = "400", description = "Validation or guardrail rejection",
            content = @Content(schema = @Schema(implementation = ErrorResponseBody.class)))
    public ResponseEntity<AiTaskResponse> selectorHelp(
            @AuthenticationPrincipal DevicePrincipal device,
            @Valid @RequestBody AiSelectorHelpRequest req) {
        return ResponseEntity.ok(orchestrator.runSelectorHelp(device.deviceId(), req, null));
    }

    @PostMapping(value = "/match/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    @Operation(summary = "Stream status stages and match analysis result via Server-Sent Events")
    @SecurityRequirement(name = "bearerAuth")
    @SecurityRequirement(name = "deviceIdHeader")
    public SseEmitter streamMatch(
            @AuthenticationPrincipal DevicePrincipal device,
            @Valid @RequestBody AiMatchRequest req) {
        return executeStreaming(() -> emitter -> {
            AiTaskResponse res = orchestrator.runMatch(
                    device.deviceId(),
                    req,
                    stage -> sendSseEvent(emitter, "status", Map.of("stage", stage)));
            sendSseEvent(emitter, "result", res);
        });
    }

    @PostMapping(value = "/tailor-cv/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    @Operation(summary = "Stream status stages and CV tailoring result via Server-Sent Events")
    @SecurityRequirement(name = "bearerAuth")
    @SecurityRequirement(name = "deviceIdHeader")
    public SseEmitter streamTailorCv(
            @AuthenticationPrincipal DevicePrincipal device,
            @Valid @RequestBody AiTailorCvRequest req) {
        return executeStreaming(() -> emitter -> {
            AiTaskResponse res = orchestrator.runTailorCv(
                    device.deviceId(),
                    req,
                    stage -> sendSseEvent(emitter, "status", Map.of("stage", stage)));
            sendSseEvent(emitter, "result", res);
        });
    }

    @PostMapping(value = "/tailor-letter/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    @Operation(summary = "Stream status stages and cover letter tailoring result via Server-Sent Events")
    @SecurityRequirement(name = "bearerAuth")
    @SecurityRequirement(name = "deviceIdHeader")
    public SseEmitter streamTailorLetter(
            @AuthenticationPrincipal DevicePrincipal device,
            @Valid @RequestBody AiTailorLetterRequest req) {
        return executeStreaming(() -> emitter -> {
            AiTaskResponse res = orchestrator.runTailorLetter(
                    device.deviceId(),
                    req,
                    stage -> sendSseEvent(emitter, "status", Map.of("stage", stage)));
            sendSseEvent(emitter, "result", res);
        });
    }

    @GetMapping(value = "/history", produces = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "List AI call history for the current pseudonymous device")
    @SecurityRequirement(name = "bearerAuth")
    @SecurityRequirement(name = "deviceIdHeader")
    public ResponseEntity<List<AiHistoryItemDto>> history(
            @AuthenticationPrincipal DevicePrincipal device,
            @RequestParam(required = false) @Size(max = 32) String taskType,
            @RequestParam(defaultValue = "50") @Min(1) @Max(100) int limit) {
        return ResponseEntity.ok(contextService.getHistory(device.deviceId(), taskType, limit));
    }

    @PostMapping("/history/{id}/feedback")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Record thumbs-up/down satisfaction rating for an AI call")
    @SecurityRequirement(name = "bearerAuth")
    @SecurityRequirement(name = "deviceIdHeader")
    public ResponseEntity<Void> feedback(
            @AuthenticationPrincipal DevicePrincipal device,
            @PathVariable UUID id,
            @Valid @RequestBody AiFeedbackRequest req) {
        contextService.submitFeedback(device.deviceId(), id, req.rating(), req.note());
        metrics.recordFeedback(req.rating());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/sessions/reset")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Reset / close an iterative refinement session")
    @SecurityRequirement(name = "bearerAuth")
    @SecurityRequirement(name = "deviceIdHeader")
    public ResponseEntity<Void> resetSession(
            @AuthenticationPrincipal DevicePrincipal device,
            @Valid @RequestBody AiSessionResetRequest req) {
        contextService.resetSession(device.deviceId(), req.sessionId());
        return ResponseEntity.noContent().build();
    }

    @GetMapping(value = "/analytics", produces = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Get AI usage & cost summary for the authenticated device")
    @SecurityRequirement(name = "bearerAuth")
    @SecurityRequirement(name = "deviceIdHeader")
    public ResponseEntity<AiUsageAnalyticsDto> deviceAnalytics(@AuthenticationPrincipal DevicePrincipal device) {
        return ResponseEntity.ok(contextService.getAnalytics(device.deviceId()));
    }

    private SseEmitter executeStreaming(java.util.function.Supplier<SseTask> taskFactory) {
        SseEmitter emitter = new SseEmitter(60_000L);
        Thread.startVirtualThread(() -> {
            try {
                taskFactory.get().run(emitter);
                emitter.complete();
            } catch (Exception ex) {
                boolean sent = sendSseEvent(emitter, "error",
                        Map.of("message", ex.getMessage() != null ? ex.getMessage() : "AI streaming error"));
                if (sent) {
                    emitter.complete();
                } else {
                    emitter.completeWithError(ex);
                }
            }
        });
        return emitter;
    }

    private static boolean sendSseEvent(SseEmitter emitter, String name, Object data) {
        try {
            emitter.send(SseEmitter.event().name(name).data(data));
            return true;
        } catch (IOException ignored) {
            return false;
        }
    }

    @FunctionalInterface
    private interface SseTask {
        void run(SseEmitter emitter) throws Exception;
    }
}
