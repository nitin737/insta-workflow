package com.instaworkflow.authservice.controller;

import com.instaworkflow.authservice.model.Tenant;
import com.instaworkflow.authservice.service.TenantManagementService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/tenants")
@PreAuthorize("hasAnyAuthority('ROLE_ADMIN', 'SCOPE_admin')")
@Tag(name = "Admin Tenant API", description = "Admin-only endpoints for provisioning tenants and managing tiers, roles, scopes, and API keys")
public class AdminTenantController {

    private final TenantManagementService tenantManagementService;

    public AdminTenantController(TenantManagementService tenantManagementService) {
        this.tenantManagementService = tenantManagementService;
    }

    @PostMapping
    @Operation(summary = "Provision a new tenant", description = "Creates a tenant with optional tier, roles, and scopes and returns its initial API key once")
    public ResponseEntity<CreateTenantResponse> createTenant(@Valid @RequestBody CreateTenantRequest request) {
        TenantManagementService.CreatedTenant created = tenantManagementService.createTenant(
                request.name(),
                request.tier(),
                request.roles(),
                request.scopes(),
                request.label(),
                null
        );
        Tenant tenant = created.tenant();
        TenantSelfServiceController.ApiKeySummary keySummary =
                TenantSelfServiceController.ApiKeySummary.from(created.apiKey());
        return ResponseEntity.status(HttpStatus.CREATED).body(new CreateTenantResponse(
                tenant.getId(),
                tenant.getName(),
                tenant.getTier(),
                tenant.isActive(),
                tenant.getRoles(),
                tenant.getScopes(),
                created.rawApiKey(),
                keySummary,
                "Store this API key securely. It will not be shown again."
        ));
    }

    @GetMapping
    @Operation(summary = "List all tenants")
    public List<TenantSelfServiceController.TenantProfileResponse> listTenants() {
        return tenantManagementService.listTenants().stream()
                .map(t -> TenantSelfServiceController.TenantProfileResponse.from(
                        t,
                        tenantManagementService.listApiKeys(t.getId()).stream()
                                .map(TenantSelfServiceController.ApiKeySummary::from)
                                .toList()
                ))
                .toList();
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get tenant by ID")
    public TenantSelfServiceController.TenantProfileResponse getTenant(@PathVariable Long id) {
        Tenant tenant = tenantManagementService.getTenant(id);
        List<TenantSelfServiceController.ApiKeySummary> keys = tenantManagementService.listApiKeys(id).stream()
                .map(TenantSelfServiceController.ApiKeySummary::from)
                .toList();
        return TenantSelfServiceController.TenantProfileResponse.from(tenant, keys);
    }

    @PatchMapping("/{id}")
    @Operation(summary = "Update tenant tier, active flag, roles, or scopes")
    public TenantSelfServiceController.TenantProfileResponse updateTenant(
            @PathVariable Long id,
            @Valid @RequestBody UpdateTenantRequest request) {
        Tenant updated = tenantManagementService.updateTenant(
                id,
                request.tier(),
                request.active(),
                request.roles(),
                request.scopes()
        );
        List<TenantSelfServiceController.ApiKeySummary> keys = tenantManagementService.listApiKeys(id).stream()
                .map(TenantSelfServiceController.ApiKeySummary::from)
                .toList();
        return TenantSelfServiceController.TenantProfileResponse.from(updated, keys);
    }

    @PostMapping("/{id}/keys")
    @Operation(summary = "Issue an additional API key for a tenant")
    public ResponseEntity<Map<String, Object>> issueKey(
            @PathVariable Long id,
            @Valid @RequestBody(required = false) IssueKeyRequest request) {
        String label = request != null ? request.label() : "additional";
        Instant expiresAt = request != null ? request.expiresAt() : null;
        TenantManagementService.IssuedApiKey issued = tenantManagementService.issueAdditionalApiKey(id, label, expiresAt);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "apiKey", issued.rawApiKey(),
                "key", TenantSelfServiceController.ApiKeySummary.from(issued.apiKey()),
                "message", "Store this API key securely. It will not be shown again."
        ));
    }

    @DeleteMapping("/{id}/keys/{keyId}")
    @Operation(summary = "Revoke an API key")
    public ResponseEntity<Void> revokeKey(@PathVariable Long id, @PathVariable UUID keyId) {
        tenantManagementService.revokeApiKey(id, keyId);
        return ResponseEntity.noContent().build();
    }

    public record CreateTenantRequest(
            @NotBlank @jakarta.validation.constraints.Size(max = 128) String name,
            @jakarta.validation.constraints.Size(max = 32) String tier,
            Set<String> roles,
            Set<String> scopes,
            @jakarta.validation.constraints.Size(max = 128) String label
    ) {}

    public record UpdateTenantRequest(
            @jakarta.validation.constraints.Size(max = 32) String tier,
            Boolean active,
            Set<String> roles,
            Set<String> scopes
    ) {}

    public record IssueKeyRequest(
            @jakarta.validation.constraints.Size(max = 128) String label,
            @jakarta.validation.constraints.Future Instant expiresAt
    ) {}

    public record CreateTenantResponse(
            Long id,
            String name,
            String tier,
            boolean active,
            Set<String> roles,
            Set<String> scopes,
            String apiKey,
            TenantSelfServiceController.ApiKeySummary key,
            String message
    ) {}
}
