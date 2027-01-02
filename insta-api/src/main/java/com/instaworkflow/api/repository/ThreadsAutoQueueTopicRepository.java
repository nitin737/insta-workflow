package com.instaworkflow.api.repository;

import com.instaworkflow.api.entity.AutoQueueTopicStatus;
import com.instaworkflow.api.entity.ThreadsAutoQueueTopic;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface ThreadsAutoQueueTopicRepository extends JpaRepository<ThreadsAutoQueueTopic, UUID> {

    List<ThreadsAutoQueueTopic> findByTenantIdOrderBySortOrderAscCreatedAtAsc(Long tenantId);

    Optional<ThreadsAutoQueueTopic> findByIdAndTenantId(UUID id, Long tenantId);

    boolean existsByThreadsAccountId(UUID threadsAccountId);

    boolean existsByTenantIdAndTopicIgnoreCase(Long tenantId, String topic);

    @Query("""
            SELECT t FROM ThreadsAutoQueueTopic t
            WHERE t.tenantId = :tenantId
              AND t.status = :status
              AND t.postStyle = :postStyle
              AND (t.threadsAccountId = :accountId OR t.threadsAccountId IS NULL)
            ORDER BY CASE WHEN t.threadsAccountId = :accountId THEN 0 ELSE 1 END,
                     t.sortOrder ASC,
                     t.createdAt ASC
            """)
    List<ThreadsAutoQueueTopic> findMatchingTopics(
            @Param("tenantId") Long tenantId,
            @Param("status") AutoQueueTopicStatus status,
            @Param("postStyle") String postStyle,
            @Param("accountId") UUID accountId);

    @Query("""
            SELECT t FROM ThreadsAutoQueueTopic t
            WHERE t.tenantId = :tenantId
              AND (:status IS NULL OR t.status = :status)
              AND (:postStyle IS NULL OR t.postStyle = :postStyle)
              AND (:accountId IS NULL OR t.threadsAccountId = :accountId OR t.threadsAccountId IS NULL)
            ORDER BY t.sortOrder ASC, t.createdAt ASC
            """)
    List<ThreadsAutoQueueTopic> searchTopics(
            @Param("tenantId") Long tenantId,
            @Param("status") AutoQueueTopicStatus status,
            @Param("postStyle") String postStyle,
            @Param("accountId") UUID accountId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Transactional
    @Query("""
            UPDATE ThreadsAutoQueueTopic t
            SET t.status = :nextStatus, t.usedJobId = :jobId, t.updatedAt = :updatedAt
            WHERE t.id = :id AND t.status = :expectedStatus
            """)
    int claimTopic(
            @Param("id") UUID id,
            @Param("expectedStatus") AutoQueueTopicStatus expectedStatus,
            @Param("nextStatus") AutoQueueTopicStatus nextStatus,
            @Param("jobId") UUID jobId,
            @Param("updatedAt") Instant updatedAt);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Transactional
    @Query("""
            UPDATE ThreadsAutoQueueTopic t
            SET t.status = :restoredStatus, t.updatedAt = :updatedAt
            WHERE t.id = :id AND t.status = :expectedStatus AND t.usedJobId IS NULL
            """)
    int releaseClaimedTopic(
            @Param("id") UUID id,
            @Param("expectedStatus") AutoQueueTopicStatus expectedStatus,
            @Param("restoredStatus") AutoQueueTopicStatus restoredStatus,
            @Param("updatedAt") Instant updatedAt);

    @Query("SELECT COALESCE(MAX(t.sortOrder), 0) FROM ThreadsAutoQueueTopic t WHERE t.tenantId = :tenantId")
    int findMaxSortOrder(@Param("tenantId") Long tenantId);
}
