package com.instaworkflow.api.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "ai_reel_projects")
@Getter
@Setter
@NoArgsConstructor
public class AiReelProjectEntity {
    @Id
    private UUID id;

    @Column(name = "tenant_id", nullable = false)
    private Long tenantId;

    @Version
    @Column(nullable = false)
    private Integer version = 1;

    @Column(length = 255)
    private String name;

    @Column(name = "state_json", columnDefinition = "TEXT", nullable = false)
    private String stateJson = "{}";

    @Column(name = "instagram_account_id")
    private UUID instagramAccountId;

    @Column(name = "brand_kit_id", length = 128)
    private String brandKitId;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
}
