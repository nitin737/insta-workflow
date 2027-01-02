package com.instaworkflow.api.repository;

import com.instaworkflow.api.entity.AutoQueueSchedule;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface AutoQueueScheduleRepository extends JpaRepository<AutoQueueSchedule, UUID> {

    List<AutoQueueSchedule> findByTenantIdOrderByCreatedAtAsc(Long tenantId);

    List<AutoQueueSchedule> findByTenantIdAndEnabledTrue(Long tenantId);

    Optional<AutoQueueSchedule> findByTenantIdAndInstagramAccountId(Long tenantId, UUID instagramAccountId);

    Optional<AutoQueueSchedule> findByIdAndTenantId(UUID id, Long tenantId);

    boolean existsByInstagramAccountId(UUID instagramAccountId);

    boolean existsByThreadsAccountId(UUID threadsAccountId);
}
