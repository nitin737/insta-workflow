package com.instaworkflow.resumeapi.controller;

import com.instaworkflow.resumeapi.service.TenantService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/tenant")
@Tag(name = "Tenant API", description = "Usage stats")
public class TenantController {

    private static final long DEFAULT_TENANT_ID = 1L;

    private final TenantService tenantService;

    public TenantController(TenantService tenantService) {
        this.tenantService = tenantService;
    }

    @GetMapping("/usage")
    @Operation(summary = "Get usage stats", description = "Returns saved resume count and async job counts by status")
    public Map<String, Object> getUsage() {
        return tenantService.getUsageStats(DEFAULT_TENANT_ID);
    }
}
