package AutoOffer.dto.registry;

import java.time.OffsetDateTime;
import java.util.UUID;

public record AdminPlatformDto(
        UUID id,
        String name,
        String code,
        String url,
        String permissionStatus,
        String permissionReference,
        OffsetDateTime permissionGrantedAt,
        OffsetDateTime updatedAt
) {}
