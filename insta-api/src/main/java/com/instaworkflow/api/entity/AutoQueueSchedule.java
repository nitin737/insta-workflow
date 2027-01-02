package com.instaworkflow.api.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "auto_queue_schedules",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_auto_queue_sched_tenant_account",
                columnNames = {"tenant_id", "instagram_account_id"}),
        indexes = @Index(
                name = "idx_auto_queue_sched_tenant_enabled",
                columnList = "tenant_id, enabled"))
public class AutoQueueSchedule {

    @Id
    @Column(nullable = false)
    private UUID id;

    @Column(name = "tenant_id", nullable = false)
    private Long tenantId;

    @Column(name = "instagram_account_id", nullable = false)
    private UUID instagramAccountId;

    @Column(name = "brand_kit_id", length = 128)
    private String brandKitId;

    @Column(nullable = false)
    private boolean enabled;

    @Column(nullable = false, length = 64)
    private String timezone = "Asia/Kolkata";

    @Column(name = "slot_times_json", columnDefinition = "TEXT", nullable = false)
    private String slotTimesJson = "[\"09:00\",\"18:00\"]";

    @Column(name = "generate_at_time", nullable = false, length = 5)
    private String generateAtTime = "20:00";

    @Column(name = "rotation_json", columnDefinition = "TEXT", nullable = false)
    private String rotationJson = "[]";

    @Column(name = "rotation_cursor", nullable = false)
    private int rotationCursor;

    @Column(name = "auto_cross_post_to_threads", nullable = false)
    private boolean autoCrossPostToThreads;

    @Column(name = "threads_account_id")
    private UUID threadsAccountId;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public AutoQueueSchedule() {}

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public Long getTenantId() { return tenantId; }
    public void setTenantId(Long tenantId) { this.tenantId = tenantId; }

    public UUID getInstagramAccountId() { return instagramAccountId; }
    public void setInstagramAccountId(UUID instagramAccountId) { this.instagramAccountId = instagramAccountId; }

    public String getBrandKitId() { return brandKitId; }
    public void setBrandKitId(String brandKitId) { this.brandKitId = brandKitId; }

    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean enabled) { this.enabled = enabled; }

    public String getTimezone() { return timezone; }
    public void setTimezone(String timezone) { this.timezone = timezone; }

    public String getSlotTimesJson() { return slotTimesJson; }
    public void setSlotTimesJson(String slotTimesJson) { this.slotTimesJson = slotTimesJson; }

    public String getGenerateAtTime() { return generateAtTime; }
    public void setGenerateAtTime(String generateAtTime) { this.generateAtTime = generateAtTime; }

    public String getRotationJson() { return rotationJson; }
    public void setRotationJson(String rotationJson) { this.rotationJson = rotationJson; }

    public int getRotationCursor() { return rotationCursor; }
    public void setRotationCursor(int rotationCursor) { this.rotationCursor = rotationCursor; }

    public boolean isAutoCrossPostToThreads() { return autoCrossPostToThreads; }
    public void setAutoCrossPostToThreads(boolean autoCrossPostToThreads) { this.autoCrossPostToThreads = autoCrossPostToThreads; }

    public UUID getThreadsAccountId() { return threadsAccountId; }
    public void setThreadsAccountId(UUID threadsAccountId) { this.threadsAccountId = threadsAccountId; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }

    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
