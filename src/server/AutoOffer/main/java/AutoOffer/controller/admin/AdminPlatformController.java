package AutoOffer.controller.admin;

import AutoOffer.dto.common.IdResponse;
import AutoOffer.dto.registry.AdminPlatformDto;
import AutoOffer.exception.ErrorResponseBody;
import AutoOffer.service.AdminModerationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/admin/platforms")
@Tag(name = "Admin Platforms", description = "Whitelist permission management (BA 2.8, R7)")
@SecurityRequirement(name = "bearerAuth")
@RequiredArgsConstructor
public class AdminPlatformController {

    private final AdminModerationService moderationService;

    public record CreatePlatformRequest(
            @NotBlank @Size(max = 100) String name,
            @NotBlank @Size(max = 50) @Pattern(regexp = "^[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$") String code,
            @NotBlank @Size(max = 255) @Pattern(regexp = "^https?://.*") String url,
            @Pattern(regexp = "^(none|pending|granted)$") String permissionStatus,
            @Size(max = 500) String permissionReference
    ) {}

    public record UpdatePermissionRequest(
            @NotBlank @Pattern(regexp = "^(none|pending|granted)$") String permissionStatus,
            @Size(max = 500) String permissionReference
    ) {}

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "List registered job boards with permission references")
    @ApiResponse(responseCode = "200", description = "Registered platforms list")
    public ResponseEntity<List<AdminPlatformDto>> list() {
        return ResponseEntity.ok(moderationService.listPlatforms());
    }

    @PostMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Register a new job board or ATS domain")
    @ApiResponse(responseCode = "201", description = "Platform created")
    @ApiResponse(responseCode = "400", description = "Validation error",
            content = @Content(schema = @Schema(implementation = ErrorResponseBody.class)))
    @ApiResponse(responseCode = "409", description = "Platform already exists",
            content = @Content(schema = @Schema(implementation = ErrorResponseBody.class)))
    public ResponseEntity<IdResponse> create(
            Authentication auth,
            @Valid @RequestBody CreatePlatformRequest req) {
        UUID id = moderationService.createPlatform(
                UUID.fromString(auth.getName()),
                req.name(),
                req.code(),
                req.url(),
                req.permissionStatus(),
                req.permissionReference());
        return ResponseEntity.status(HttpStatus.CREATED).body(new IdResponse(id));
    }

    @PatchMapping("/{id}/permission")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Grant or revoke platform automated-collection permission")
    @ApiResponse(responseCode = "204", description = "Permission updated")
    @ApiResponse(responseCode = "400", description = "Invalid permission update",
            content = @Content(schema = @Schema(implementation = ErrorResponseBody.class)))
    @ApiResponse(responseCode = "404", description = "Platform not found",
            content = @Content(schema = @Schema(implementation = ErrorResponseBody.class)))
    public ResponseEntity<Void> updatePermission(
            @PathVariable UUID id,
            Authentication auth,
            @Valid @RequestBody UpdatePermissionRequest req) {
        moderationService.updatePlatformPermission(
                id, UUID.fromString(auth.getName()), req.permissionStatus(), req.permissionReference());
        return ResponseEntity.noContent().build();
    }
}
