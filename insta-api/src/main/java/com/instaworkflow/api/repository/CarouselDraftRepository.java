package com.instaworkflow.api.repository;

import com.instaworkflow.api.entity.CarouselDraftEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface CarouselDraftRepository extends JpaRepository<CarouselDraftEntity, String> {

    List<CarouselDraftEntity> findByTenantIdOrderByUpdatedAtDesc(Long tenantId);

    Optional<CarouselDraftEntity> findByIdAndTenantId(String id, Long tenantId);
}
