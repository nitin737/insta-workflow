package com.instaworkflow.api.repository;

import com.instaworkflow.api.entity.ThreadsAccount;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ThreadsAccountRepository extends JpaRepository<ThreadsAccount, UUID> {

    List<ThreadsAccount> findByTenantIdOrderByHandleAsc(Long tenantId);

    Optional<ThreadsAccount> findByIdAndTenantId(UUID id, Long tenantId);

    boolean existsByTenantIdAndThreadsUserId(Long tenantId, String threadsUserId);
}
