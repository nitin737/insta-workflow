package com.instaworkflow.api.repository;

import com.instaworkflow.api.entity.AutoQueueSlot;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface AutoQueueSlotRepository extends JpaRepository<AutoQueueSlot, UUID> {

    Optional<AutoQueueSlot> findByIdAndTenantId(UUID id, Long tenantId);

    Optional<AutoQueueSlot> findByTenantIdAndInstagramAccountIdAndScheduledAt(
            Long tenantId, UUID instagramAccountId, Instant scheduledAt);

    boolean existsByTenantIdAndInstagramAccountIdAndScheduledAt(
            Long tenantId, UUID instagramAccountId, Instant scheduledAt);

    @Query("""
            SELECT s FROM AutoQueueSlot s
            WHERE s.tenantId = :tenantId
              AND s.scheduledAt >= :from
              AND s.scheduledAt < :to
              AND (:accountId IS NULL OR s.instagramAccountId = :accountId)
            ORDER BY s.scheduledAt ASC, s.createdAt ASC
            """)
    List<AutoQueueSlot> findInDateRange(
            @Param("tenantId") Long tenantId,
            @Param("from") Instant from,
            @Param("to") Instant to,
            @Param("accountId") UUID accountId);
}
