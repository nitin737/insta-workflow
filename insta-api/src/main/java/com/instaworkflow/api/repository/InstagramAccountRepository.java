package com.instaworkflow.api.repository;

import com.instaworkflow.api.entity.InstagramAccount;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface InstagramAccountRepository extends JpaRepository<InstagramAccount, UUID> {

    List<InstagramAccount> findByTenantIdOrderByHandleAsc(Long tenantId);

    Optional<InstagramAccount> findByIdAndTenantId(UUID id, Long tenantId);

    boolean existsByTenantIdAndIgUserId(Long tenantId, String igUserId);
}
