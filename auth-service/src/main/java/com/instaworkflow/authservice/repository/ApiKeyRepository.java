package com.instaworkflow.authservice.repository;

import com.instaworkflow.authservice.model.ApiKey;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ApiKeyRepository extends JpaRepository<ApiKey, UUID> {
    Optional<ApiKey> findByKeyHash(String keyHash);
    List<ApiKey> findAllByTenantIdOrderByCreatedAtDesc(Long tenantId);
    List<ApiKey> findAllByTenantIdAndRevokedFalse(Long tenantId);
    Optional<ApiKey> findByIdAndTenantId(UUID id, Long tenantId);
}
