package com.instaworkflow.api.repository;

import com.instaworkflow.api.entity.AiReelPolicyResultEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface AiReelPolicyResultRepository extends JpaRepository<AiReelPolicyResultEntity, UUID> {
    List<AiReelPolicyResultEntity> findByJobIdAndTenantIdOrderByCreatedAtAsc(UUID jobId, Long tenantId);

    List<AiReelPolicyResultEntity> findByJobIdAndTenantIdAndPhaseOrderByCreatedAtAsc(
            UUID jobId, Long tenantId, String phase);
}
