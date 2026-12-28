package com.instaworkflow.api.repository;

import com.instaworkflow.api.entity.AiReelProjectEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AiReelProjectRepository extends JpaRepository<AiReelProjectEntity, UUID> {
    List<AiReelProjectEntity> findByTenantIdOrderByUpdatedAtDesc(Long tenantId);
    Optional<AiReelProjectEntity> findByIdAndTenantId(UUID id, Long tenantId);
}
