package com.instaworkflow.api.repository;

import com.instaworkflow.api.entity.AiReelProgressEventEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface AiReelProgressEventRepository extends JpaRepository<AiReelProgressEventEntity, UUID> {
    List<AiReelProgressEventEntity> findByJobIdAndTenantIdOrderBySequenceAsc(UUID jobId, Long tenantId);
}
