package com.instaworkflow.api.repository;

import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Repository
public interface JobRepository extends JpaRepository<Job, UUID> {
    List<Job> findByStatus(JobStatus status);

    List<Job> findByStatusIn(List<JobStatus> statuses);

    boolean existsByTopicIgnoreCase(String topic);

    List<Job> findTop20ByOrderByCreatedAtDesc();

    List<Job> findTop20ByTenantIdOrderByCreatedAtDesc(Long tenantId);

    java.util.Optional<Job> findByIdAndTenantId(UUID id, Long tenantId);

    @Query("SELECT j FROM Job j WHERE j.status = :status AND (j.scheduledAt IS NULL OR j.scheduledAt <= :now)")
    List<Job> findReadyToPublish(@Param("status") JobStatus status, @Param("now") LocalDateTime now);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Transactional
    @Query("UPDATE Job j SET j.status = :next WHERE j.id = :id AND j.status = :expected")
    int transitionStatus(
            @Param("id") UUID id,
            @Param("expected") JobStatus expected,
            @Param("next") JobStatus next);
}
