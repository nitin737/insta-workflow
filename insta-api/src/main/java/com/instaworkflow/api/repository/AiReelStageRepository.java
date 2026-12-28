package com.instaworkflow.api.repository;

import com.instaworkflow.api.entity.AiReelStageEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AiReelStageRepository extends JpaRepository<AiReelStageEntity, UUID> {
    List<AiReelStageEntity> findByJobIdAndTenantIdOrderByCreatedAtAsc(UUID jobId, Long tenantId);
    Optional<AiReelStageEntity> findByJobIdAndTenantIdAndName(UUID jobId, Long tenantId, String name);
}
