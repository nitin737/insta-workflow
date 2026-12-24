package com.instaworkflow.resumeapi.controller;

import com.instaworkflow.resumeapi.security.AuthenticatedTenant;
import com.instaworkflow.resumeapi.service.TenantService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/tenant")
@Tag(name = "Tenant API", description = "Tenant usage stats (identity & key lifecycle moved to auth-service)")
public class TenantController {

    private final TenantService tenantService;
    private final String authServiceUrl;

    public TenantController(TenantService tenantService,
                            @Value("${auth.service-url:http://localhost:8083}") String authServiceUrl) {
        this.tenantService = tenantService;
        this.authServiceUrl = authServiceUrl;
    }

    /**
     * @deprecated Moved to auth-service (`GET /api/v1/tenants/me`).
     */
    @Deprecated
    @GetMapping("/me")
    @Operation(summary = "Get tenant profile (deprecated)", description = "Returns claims-based tenant profile. Moved to auth-service GET /api/v1/tenants/me")
    public ResponseEntity<Map<String, Object>> getProfile(Authentication authentication) {
        AuthenticatedTenant tenant = AuthenticatedTenant.fromAuthentication(authentication);
        return ResponseEntity.ok()
                .header("Deprecation", "true")
                .header("Link", "<" + authServiceUrl + "/api/v1/tenants/me>; rel=\"successor-version\"")
                .body(tenantService.getTenantProfile(tenant));
    }

    /**
     * @deprecated Moved to auth-service (`POST /api/v1/tenants/api-key/rotate`).
     */
    @Deprecated
    @PostMapping("/api-key/rotate")
    @Operation(summary = "Rotate API key (moved to auth-service)", description = "Credential lifecycle is now owned by auth-service")
    public ResponseEntity<Map<String, String>> rotateApiKey() {
        return ResponseEntity.status(HttpStatus.GONE)
                .body(Map.of(
                        "error", "endpoint_moved",
                        "message", "API key rotation has moved to auth-service.",
                        "movedTo", authServiceUrl + "/api/v1/tenants/api-key/rotate"
                ));
    }

    @GetMapping("/usage")
    @Operation(summary = "Get tenant usage stats", description = "Returns saved resume count and async job counts by status")
    public Map<String, Object> getUsage(Authentication authentication) {
        AuthenticatedTenant tenant = AuthenticatedTenant.fromAuthentication(authentication);
        return tenantService.getUsageStats(tenant.tenantId());
    }
}
