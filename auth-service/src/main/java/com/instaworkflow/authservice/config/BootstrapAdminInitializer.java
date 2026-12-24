package com.instaworkflow.authservice.config;

import com.instaworkflow.authservice.model.Tenant;
import com.instaworkflow.authservice.repository.TenantRepository;
import com.instaworkflow.authservice.service.TenantManagementService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

import java.util.LinkedHashSet;
import java.util.Set;

@Component
public class BootstrapAdminInitializer implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(BootstrapAdminInitializer.class);

    private final AuthProperties authProperties;
    private final TenantRepository tenantRepository;
    private final TenantManagementService tenantManagementService;

    public BootstrapAdminInitializer(AuthProperties authProperties,
                                     TenantRepository tenantRepository,
                                     TenantManagementService tenantManagementService) {
        this.authProperties = authProperties;
        this.tenantRepository = tenantRepository;
        this.tenantManagementService = tenantManagementService;
    }

    @Override
    public void run(ApplicationArguments args) {
        String adminKey = authProperties.bootstrap().adminApiKey();
        String adminName = authProperties.bootstrap().adminName();

        if (adminKey == null || adminKey.isBlank()) {
            return;
        }
        if (adminName == null || adminName.isBlank()) {
            adminName = "admin";
        }
        if (tenantRepository.existsByName(adminName)) {
            log.info("Bootstrap admin tenant '{}' already exists; skipping initialization.", adminName);
            return;
        }

        Set<String> scopes = new LinkedHashSet<>(Tenant.DEFAULT_SCOPES);
        scopes.add("admin");

        tenantManagementService.createTenant(
                adminName,
                "enterprise",
                Set.of("ROLE_ADMIN", "ROLE_TENANT"),
                scopes,
                "bootstrap-admin",
                adminKey
        );
        log.info("Initialized bootstrap admin tenant '{}'.", adminName);
    }
}
