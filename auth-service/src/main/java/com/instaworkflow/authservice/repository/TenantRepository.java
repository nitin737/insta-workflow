package com.instaworkflow.authservice.repository;

import com.instaworkflow.authservice.model.Tenant;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface TenantRepository extends JpaRepository<Tenant, Long> {
    Optional<Tenant> findByName(String name);
    Optional<Tenant> findByApiKeyHash(String apiKeyHash);
    boolean existsByName(String name);
}
