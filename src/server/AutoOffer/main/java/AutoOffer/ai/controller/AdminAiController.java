package AutoOffer.ai.controller;

import AutoOffer.ai.dto.AiUsageAnalyticsDto;
import AutoOffer.ai.pipeline.AiContextService;
import AutoOffer.ai.rag.MarkdownKbIngestionService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/ai")
@Tag(name = "Admin AI & RAG", description = "Markdown KB re-indexing & global AI usage analytics")
@SecurityRequirement(name = "bearerAuth")
@RequiredArgsConstructor
public class AdminAiController {

    private final MarkdownKbIngestionService kbIngestionService;
    private final AiContextService contextService;

    @PostMapping(value = "/kb/reindex", produces = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Re-scan and index all Markdown knowledge base files")
    public ResponseEntity<MarkdownKbIngestionService.IngestionSummary> reindexKb() {
        return ResponseEntity.ok(kbIngestionService.ingestAll());
    }

    @GetMapping(value = "/analytics", produces = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Get global AI usage, latency, and cost metrics across all devices")
    public ResponseEntity<AiUsageAnalyticsDto> globalAnalytics() {
        return ResponseEntity.ok(contextService.getAnalytics(null));
    }
}
