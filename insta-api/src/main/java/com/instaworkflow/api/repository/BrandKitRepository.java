package com.instaworkflow.api.repository;

import com.instaworkflow.api.entity.BrandKitEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface BrandKitRepository extends JpaRepository<BrandKitEntity, String> {

    List<BrandKitEntity> findByTenantIdOrderByIsDefaultDescUpdatedAtDesc(Long tenantId);

    Optional<BrandKitEntity> findByIdAndTenantId(String id, Long tenantId);

    boolean existsByInstagramAccountId(UUID instagramAccountId);

    boolean existsByThreadsAccountId(UUID threadsAccountId);
}
