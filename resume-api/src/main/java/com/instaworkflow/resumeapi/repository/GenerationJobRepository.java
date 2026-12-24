package com.instaworkflow.resumeapi.repository;

import com.instaworkflow.resumeapi.model.GenerationJob;
import com.instaworkflow.resumeapi.model.GenerationJobStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface GenerationJobRepository extends JpaRepository<GenerationJob, UUID> {
    Optional<GenerationJob> findByIdAndTenantId(UUID id, Long tenantId);
    Page<GenerationJob> findAllByTenantIdOrderByCreatedAtDesc(Long tenantId, Pageable pageable);
    long countByTenantId(Long tenantId);
    long countByTenantIdAndStatus(Long tenantId, GenerationJobStatus status);
}
