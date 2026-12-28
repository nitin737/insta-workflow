package com.instaworkflow.api.repository;

import com.instaworkflow.api.entity.AiReelJobEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AiReelJobRepository extends JpaRepository<AiReelJobEntity, UUID> {
    List<AiReelJobEntity> findByProjectIdAndTenantIdOrderByCreatedAtDesc(UUID projectId, Long tenantId);
    Optional<AiReelJobEntity> findByIdAndTenantId(UUID id, Long tenantId);
}
