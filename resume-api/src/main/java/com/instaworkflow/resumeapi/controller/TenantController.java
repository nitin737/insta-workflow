package com.instaworkflow.resumeapi.controller;

import com.instaworkflow.resumeapi.model.Tenant;
import com.instaworkflow.resumeapi.service.TenantService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/tenant")
@Tag(name = "Tenant API", description = "Self-service tenant profile, API key rotation, and usage endpoints")
public class TenantController {

    private final TenantService tenantService;

    public TenantController(TenantService tenantService) {
        this.tenantService = tenantService;
    }

    @GetMapping("/me")
    @Operation(summary = "Get tenant profile", description = "Returns the authenticated tenant profile, tier, and rate limit")
    public Map<String, Object> getProfile(Authentication authentication) {
        Tenant tenant = (Tenant) authentication.getPrincipal();
        return tenantService.getTenantProfile(tenant);
    }

    @PostMapping("/api-key/rotate")
    @Operation(summary = "Rotate API key", description = "Generates a new API key, replaces the stored SHA-256 hash, and returns the new key once")
    public Map<String, String> rotateApiKey(Authentication authentication) {
        Tenant tenant = (Tenant) authentication.getPrincipal();
        String newKey = tenantService.rotateApiKey(tenant);
        return Map.of(
                "apiKey", newKey,
                "message", "Store this key securely. It will not be shown again."
        );
    }

    @GetMapping("/usage")
    @Operation(summary = "Get tenant usage stats", description = "Returns saved resume count and async job counts by status")
    public Map<String, Object> getUsage(Authentication authentication) {
        Tenant tenant = (Tenant) authentication.getPrincipal();
        return tenantService.getUsageStats(tenant.getId());
    }
}
