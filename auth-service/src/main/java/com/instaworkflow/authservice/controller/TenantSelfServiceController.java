package com.instaworkflow.authservice.controller;

import com.instaworkflow.authservice.model.ApiKey;
import com.instaworkflow.authservice.model.Tenant;
import com.instaworkflow.authservice.service.TenantManagementService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/tenants")
@Tag(name = "Tenant Self-Service API", description = "Authenticated tenant profile and API key rotation")
public class TenantSelfServiceController {

    private final TenantManagementService tenantManagementService;

    public TenantSelfServiceController(TenantManagementService tenantManagementService) {
        this.tenantManagementService = tenantManagementService;
    }

    @GetMapping("/me")
    @Operation(summary = "Get current tenant profile", description = "Returns the authenticated tenant profile, roles, scopes, and key metadata")
    public TenantProfileResponse getMe(@AuthenticationPrincipal Jwt jwt) {
        Long tenantId = parseTenantId(jwt);
        Tenant tenant = tenantManagementService.getTenant(tenantId);
        if (!tenant.isActive()) {
            throw new IllegalStateException("Tenant is inactive");
        }
        List<ApiKeySummary> keys = tenantManagementService.listApiKeys(tenantId).stream()
                .map(ApiKeySummary::from)
                .toList();
        return TenantProfileResponse.from(tenant, keys);
    }

    @PostMapping("/api-key/rotate")
    @Operation(summary = "Rotate API key", description = "Revokes active keys, issues a new API key, and returns the raw key once")
    public Map<String, Object> rotateApiKey(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody(required = false) RotateRequest request) {
        Long tenantId = parseTenantId(jwt);
        String label = request != null ? request.label() : "rotated";
        TenantManagementService.IssuedApiKey issued = tenantManagementService.rotatePrimaryApiKey(tenantId, label);
        return Map.of(
                "apiKey", issued.rawApiKey(),
                "keyId", issued.apiKey().getId().toString(),
                "keyPrefix", issued.apiKey().getKeyPrefix(),
                "message", "Store this key securely. It will not be shown again."
        );
    }

    private Long parseTenantId(Jwt jwt) {
        if (jwt == null || jwt.getSubject() == null || jwt.getSubject().isBlank()) {
            throw new IllegalArgumentException("Missing tenant subject in JWT");
        }
        try {
            return Long.parseLong(jwt.getSubject().trim());
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Invalid tenant subject in JWT");
        }
    }

    public record RotateRequest(String label) {}

    public record ApiKeySummary(
            UUID id,
            String keyPrefix,
            String label,
            boolean revoked,
            Instant expiresAt,
            Instant lastUsedAt,
            Instant createdAt
    ) {
        public static ApiKeySummary from(ApiKey key) {
            return new ApiKeySummary(
                    key.getId(),
                    key.getKeyPrefix(),
                    key.getLabel(),
                    key.isRevoked(),
                    key.getExpiresAt(),
                    key.getLastUsedAt(),
                    key.getCreatedAt()
            );
        }
    }

    public record TenantProfileResponse(
            Long id,
            String name,
            String tier,
            boolean active,
            Set<String> roles,
            Set<String> scopes,
            Instant createdAt,
            Instant updatedAt,
            List<ApiKeySummary> apiKeys
    ) {
        public static TenantProfileResponse from(Tenant tenant, List<ApiKeySummary> keys) {
            return new TenantProfileResponse(
                    tenant.getId(),
                    tenant.getName(),
                    tenant.getTier(),
                    tenant.isActive(),
                    tenant.getRoles(),
                    tenant.getScopes(),
                    tenant.getCreatedAt(),
                    tenant.getUpdatedAt(),
                    keys
            );
        }
    }
}
