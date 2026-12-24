package com.instaworkflow.resumeapi.repository;

import com.instaworkflow.resumeapi.model.ResumeVersion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface ResumeVersionRepository extends JpaRepository<ResumeVersion, UUID> {
    List<ResumeVersion> findByResumeIdAndTenantIdOrderByVersionNumberDesc(UUID resumeId, Long tenantId);
    Optional<ResumeVersion> findByResumeIdAndTenantIdAndVersionNumber(UUID resumeId, Long tenantId, Integer versionNumber);
    void deleteByResumeIdAndTenantId(UUID resumeId, Long tenantId);
}
