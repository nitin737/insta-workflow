package com.instaworkflow.api.repository;

import com.instaworkflow.api.entity.AiReelSnapshotEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface AiReelSnapshotRepository extends JpaRepository<AiReelSnapshotEntity, UUID> {
    List<AiReelSnapshotEntity> findByProjectIdAndTenantIdOrderByCreatedAtDesc(UUID projectId, Long tenantId);
}
