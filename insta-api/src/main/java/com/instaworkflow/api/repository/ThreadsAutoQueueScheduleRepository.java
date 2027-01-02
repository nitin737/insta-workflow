package com.instaworkflow.api.repository;

import com.instaworkflow.api.entity.ThreadsAutoQueueSchedule;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface ThreadsAutoQueueScheduleRepository extends JpaRepository<ThreadsAutoQueueSchedule, UUID> {

    List<ThreadsAutoQueueSchedule> findByTenantIdOrderByCreatedAtAsc(Long tenantId);

    List<ThreadsAutoQueueSchedule> findByTenantIdAndEnabledTrue(Long tenantId);

    Optional<ThreadsAutoQueueSchedule> findByIdAndTenantId(UUID id, Long tenantId);

    Optional<ThreadsAutoQueueSchedule> findByTenantIdAndThreadsAccountId(Long tenantId, UUID threadsAccountId);

    boolean existsByThreadsAccountId(UUID threadsAccountId);
}
