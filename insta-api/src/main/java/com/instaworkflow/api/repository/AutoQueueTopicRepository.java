package com.instaworkflow.api.repository;

import com.instaworkflow.api.entity.AutoQueueTopic;
import com.instaworkflow.api.entity.AutoQueueTopicStatus;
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
public interface AutoQueueTopicRepository extends JpaRepository<AutoQueueTopic, UUID> {

    List<AutoQueueTopic> findByTenantIdOrderBySortOrderAscCreatedAtAsc(Long tenantId);

    List<AutoQueueTopic> findByTenantIdAndStatusOrderBySortOrderAscCreatedAtAsc(
            Long tenantId, AutoQueueTopicStatus status);

    Optional<AutoQueueTopic> findByIdAndTenantId(UUID id, Long tenantId);

    boolean existsByInstagramAccountId(UUID instagramAccountId);

    boolean existsByTenantIdAndTopicIgnoreCase(Long tenantId, String topic);

    @Query("""
            SELECT t FROM AutoQueueTopic t
            WHERE t.tenantId = :tenantId
              AND t.status = :status
              AND t.deckFormat = :deckFormat
              AND (t.instagramAccountId = :accountId OR t.instagramAccountId IS NULL)
            ORDER BY CASE WHEN t.instagramAccountId = :accountId THEN 0 ELSE 1 END,
                     t.sortOrder ASC,
                     t.createdAt ASC
            """)
    List<AutoQueueTopic> findMatchingTopics(
            @Param("tenantId") Long tenantId,
            @Param("status") AutoQueueTopicStatus status,
            @Param("deckFormat") String deckFormat,
            @Param("accountId") UUID accountId);

    @Query("""
            SELECT t FROM AutoQueueTopic t
            WHERE t.tenantId = :tenantId
              AND (:status IS NULL OR t.status = :status)
              AND (:deckFormat IS NULL OR t.deckFormat = :deckFormat)
              AND (:accountId IS NULL OR t.instagramAccountId = :accountId OR t.instagramAccountId IS NULL)
            ORDER BY t.sortOrder ASC, t.createdAt ASC
            """)
    List<AutoQueueTopic> searchTopics(
            @Param("tenantId") Long tenantId,
            @Param("status") AutoQueueTopicStatus status,
            @Param("deckFormat") String deckFormat,
            @Param("accountId") UUID accountId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Transactional
    @Query("""
            UPDATE AutoQueueTopic t
            SET t.status = :nextStatus, t.usedJobId = :jobId, t.updatedAt = :updatedAt
            WHERE t.id = :id AND t.status = :expectedStatus
            """)
    int claimTopic(
            @Param("id") UUID id,
            @Param("expectedStatus") AutoQueueTopicStatus expectedStatus,
            @Param("nextStatus") AutoQueueTopicStatus nextStatus,
            @Param("jobId") UUID jobId,
            @Param("updatedAt") Instant updatedAt);

    @Query("SELECT COALESCE(MAX(t.sortOrder), 0) FROM AutoQueueTopic t WHERE t.tenantId = :tenantId")
    int findMaxSortOrder(@Param("tenantId") Long tenantId);
}
