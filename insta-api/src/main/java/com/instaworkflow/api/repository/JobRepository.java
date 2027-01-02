package com.instaworkflow.api.repository;

import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.entity.ThreadsPublishStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Repository
public interface JobRepository extends JpaRepository<Job, UUID> {
    List<Job> findByStatus(JobStatus status);

    List<Job> findByStatusIn(List<JobStatus> statuses);

    boolean existsByTopicIgnoreCase(String topic);

    boolean existsByTenantIdAndInstagramAccountIdAndTopicIgnoreCaseAndStatusNot(
            Long tenantId, UUID instagramAccountId, String topic, JobStatus excludedStatus);

    boolean existsByTenantIdAndThreadsAccountIdAndTopicIgnoreCaseAndStatusNot(
            Long tenantId, UUID threadsAccountId, String topic, JobStatus excludedStatus);

    boolean existsByInstagramAccountId(UUID instagramAccountId);

    boolean existsByThreadsAccountId(UUID threadsAccountId);

    List<Job> findByThreadsStatus(ThreadsPublishStatus threadsStatus);

    @Query("""
            SELECT j FROM Job j
            WHERE j.publishToThreads = true
              AND j.threadsStatus = :threadsStatus
              AND (j.mediaFormat IS NULL OR UPPER(j.mediaFormat) <> 'THREADS_TEXT'
                   OR j.status = com.instaworkflow.api.entity.JobStatus.APPROVED)
              AND (j.scheduledAt IS NULL OR j.scheduledAt <= :now)
            """)
    List<Job> findReadyToPublishToThreads(
            @Param("threadsStatus") ThreadsPublishStatus threadsStatus,
            @Param("now") Instant now);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Transactional
    @Query("UPDATE Job j SET j.threadsStatus = :next WHERE j.id = :id AND j.threadsStatus = :expected")
    int transitionThreadsStatus(
            @Param("id") UUID id,
            @Param("expected") ThreadsPublishStatus expected,
            @Param("next") ThreadsPublishStatus next);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Transactional
    @Query("""
            UPDATE Job j
               SET j.threadsStatus = :next,
                   j.threadsErrorMessage = :errorMessage
             WHERE j.id = :id
               AND j.threadsStatus = :expected
            """)
    int recoverThreadsStatus(
            @Param("id") UUID id,
            @Param("expected") ThreadsPublishStatus expected,
            @Param("next") ThreadsPublishStatus next,
            @Param("errorMessage") String errorMessage);

    long countByMediaFormatAndStatus(String mediaFormat, JobStatus status);

    List<Job> findTop20ByOrderByCreatedAtDesc();

    List<Job> findTop20ByTenantIdOrderByCreatedAtDesc(Long tenantId);

    List<Job> findTop20ByInstagramAccountIdOrderByCreatedAtDesc(UUID instagramAccountId);

    List<Job> findTop20ByTenantIdAndInstagramAccountIdOrderByCreatedAtDesc(
            Long tenantId, UUID instagramAccountId);

    java.util.Optional<Job> findByIdAndTenantId(UUID id, Long tenantId);

    @Query("""
            SELECT j FROM Job j
            WHERE j.status = :status
              AND (j.mediaFormat IS NULL OR UPPER(j.mediaFormat) <> 'THREADS_TEXT')
              AND (j.scheduledAt IS NULL OR j.scheduledAt <= :now)
            """)
    List<Job> findReadyToPublish(@Param("status") JobStatus status, @Param("now") Instant now);

    @Query("""
            SELECT j FROM Job j
            WHERE (j.scheduledAt IS NOT NULL AND j.scheduledAt >= :from AND j.scheduledAt < :to)
               OR (j.scheduledAt IS NULL AND j.createdAt >= :from AND j.createdAt < :to)
            ORDER BY COALESCE(j.scheduledAt, j.createdAt) DESC
            """)
    List<Job> findInDateRange(
            @Param("from") Instant from,
            @Param("to") Instant to);

    @Query("""
            SELECT j FROM Job j
            WHERE j.tenantId = :tenantId
              AND ((j.scheduledAt IS NOT NULL AND j.scheduledAt >= :from AND j.scheduledAt < :to)
                OR (j.scheduledAt IS NULL AND j.createdAt >= :from AND j.createdAt < :to))
            ORDER BY COALESCE(j.scheduledAt, j.createdAt) DESC
            """)
    List<Job> findByTenantIdInDateRange(
            @Param("tenantId") Long tenantId,
            @Param("from") Instant from,
            @Param("to") Instant to);

    @Query("""
            SELECT j FROM Job j
            WHERE j.instagramAccountId = :instagramAccountId
              AND ((j.scheduledAt IS NOT NULL AND j.scheduledAt >= :from AND j.scheduledAt < :to)
                OR (j.scheduledAt IS NULL AND j.createdAt >= :from AND j.createdAt < :to))
            ORDER BY COALESCE(j.scheduledAt, j.createdAt) DESC
            """)
    List<Job> findByInstagramAccountIdInDateRange(
            @Param("instagramAccountId") UUID instagramAccountId,
            @Param("from") Instant from,
            @Param("to") Instant to);

    @Query("""
            SELECT j FROM Job j
            WHERE j.tenantId = :tenantId
              AND j.instagramAccountId = :instagramAccountId
              AND ((j.scheduledAt IS NOT NULL AND j.scheduledAt >= :from AND j.scheduledAt < :to)
                OR (j.scheduledAt IS NULL AND j.createdAt >= :from AND j.createdAt < :to))
            ORDER BY COALESCE(j.scheduledAt, j.createdAt) DESC
            """)
    List<Job> findByTenantIdAndInstagramAccountIdInDateRange(
            @Param("tenantId") Long tenantId,
            @Param("instagramAccountId") UUID instagramAccountId,
            @Param("from") Instant from,
            @Param("to") Instant to);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Transactional
    @Query("UPDATE Job j SET j.status = :next WHERE j.id = :id AND j.status = :expected")
    int transitionStatus(
            @Param("id") UUID id,
            @Param("expected") JobStatus expected,
            @Param("next") JobStatus next);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Transactional
    @Query("UPDATE Job j SET j.status = :next, j.errorMessage = :errorMessage WHERE j.id = :id AND j.status = :expected")
    int recoverStatus(
            @Param("id") UUID id,
            @Param("expected") JobStatus expected,
            @Param("next") JobStatus next,
            @Param("errorMessage") String errorMessage);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Transactional
    @Query("""
            UPDATE Job j
               SET j.status = :next,
                   j.scheduledAt = CASE WHEN :clearSchedule = true THEN NULL ELSE j.scheduledAt END,
                   j.threadsStatus = CASE WHEN j.threadsStatus = com.instaworkflow.api.entity.ThreadsPublishStatus.PENDING THEN NULL ELSE j.threadsStatus END,
                   j.threadsErrorMessage = CASE WHEN j.threadsStatus = com.instaworkflow.api.entity.ThreadsPublishStatus.PENDING THEN NULL ELSE j.threadsErrorMessage END
             WHERE j.id = :id
               AND (j.tenantId = :tenantId OR (:allowNullTenant = true AND j.tenantId IS NULL))
               AND j.status = :expected
            """)
    int unapproveIfStatusMatches(
            @Param("id") UUID id,
            @Param("tenantId") Long tenantId,
            @Param("allowNullTenant") boolean allowNullTenant,
            @Param("expected") JobStatus expected,
            @Param("next") JobStatus next,
            @Param("clearSchedule") boolean clearSchedule);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Transactional
    @Query("""
            DELETE FROM Job j
             WHERE j.id = :id
               AND (j.tenantId = :tenantId OR (:allowNullTenant = true AND j.tenantId IS NULL))
               AND j.status IN :allowedStatuses
            """)
    int deleteIfStatusIn(
            @Param("id") UUID id,
            @Param("tenantId") Long tenantId,
            @Param("allowNullTenant") boolean allowNullTenant,
            @Param("allowedStatuses") Collection<JobStatus> allowedStatuses);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Transactional
    @Query("UPDATE Job j SET j.status = :status WHERE j.id = :id")
    int updateStatusIfPresent(@Param("id") UUID id, @Param("status") JobStatus status);

    @Query("SELECT COUNT(j) FROM Job j WHERE :url MEMBER OF j.imageUrls")
    long countJobsWithImageUrl(@Param("url") String url);

    long countByPdfUrl(String pdfUrl);

    long countByVideoUrl(String videoUrl);

    long countByCoverUrl(String coverUrl);
}
