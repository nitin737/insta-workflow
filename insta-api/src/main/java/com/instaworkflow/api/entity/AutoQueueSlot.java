package com.instaworkflow.api.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "auto_queue_slots",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_auto_queue_slot_account_time",
                columnNames = {"tenant_id", "instagram_account_id", "scheduled_at"}),
        indexes = {
                @Index(name = "idx_auto_queue_slots_tenant_sched", columnList = "tenant_id, scheduled_at"),
                @Index(name = "idx_auto_queue_slots_account_sched", columnList = "instagram_account_id, scheduled_at")
        })
public class AutoQueueSlot {

    @Id
    @Column(nullable = false)
    private UUID id;

    @Column(name = "tenant_id", nullable = false)
    private Long tenantId;

    @Column(name = "schedule_id", nullable = false)
    private UUID scheduleId;

    @Column(name = "instagram_account_id", nullable = false)
    private UUID instagramAccountId;

    @Column(name = "scheduled_at", nullable = false)
    private Instant scheduledAt;

    @Column(name = "slot_label", nullable = false, length = 16)
    private String slotLabel;

    @Column(name = "job_id")
    private UUID jobId;

    @Enumerated(EnumType.STRING)
    @Column(name = "slot_state", nullable = false, length = 24)
    private AutoQueueSlotState slotState;

    @Enumerated(EnumType.STRING)
    @Column(name = "source_kind", length = 32)
    private AutoQueueSourceKind sourceKind;

    @Column(name = "deck_format", length = 32)
    private String deckFormat;

    @Column(length = 128)
    private String pillar;

    @Column(length = 64)
    private String tone;

    @Column(name = "slide_count")
    private Integer slideCount;

    @Column(name = "rotation_index")
    private Integer rotationIndex;

    @Column(name = "error_code", length = 32)
    private String errorCode;

    @Column(name = "error_message", columnDefinition = "TEXT")
    private String errorMessage;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public AutoQueueSlot() {}

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public Long getTenantId() { return tenantId; }
    public void setTenantId(Long tenantId) { this.tenantId = tenantId; }

    public UUID getScheduleId() { return scheduleId; }
    public void setScheduleId(UUID scheduleId) { this.scheduleId = scheduleId; }

    public UUID getInstagramAccountId() { return instagramAccountId; }
    public void setInstagramAccountId(UUID instagramAccountId) { this.instagramAccountId = instagramAccountId; }

    public Instant getScheduledAt() { return scheduledAt; }
    public void setScheduledAt(Instant scheduledAt) { this.scheduledAt = scheduledAt; }

    public String getSlotLabel() { return slotLabel; }
    public void setSlotLabel(String slotLabel) { this.slotLabel = slotLabel; }

    public UUID getJobId() { return jobId; }
    public void setJobId(UUID jobId) { this.jobId = jobId; }

    public AutoQueueSlotState getSlotState() { return slotState; }
    public void setSlotState(AutoQueueSlotState slotState) { this.slotState = slotState; }

    public AutoQueueSourceKind getSourceKind() { return sourceKind; }
    public void setSourceKind(AutoQueueSourceKind sourceKind) { this.sourceKind = sourceKind; }

    public String getDeckFormat() { return deckFormat; }
    public void setDeckFormat(String deckFormat) { this.deckFormat = deckFormat; }

    public String getPillar() { return pillar; }
    public void setPillar(String pillar) { this.pillar = pillar; }

    public String getTone() { return tone; }
    public void setTone(String tone) { this.tone = tone; }

    public Integer getSlideCount() { return slideCount; }
    public void setSlideCount(Integer slideCount) { this.slideCount = slideCount; }

    public Integer getRotationIndex() { return rotationIndex; }
    public void setRotationIndex(Integer rotationIndex) { this.rotationIndex = rotationIndex; }

    public String getErrorCode() { return errorCode; }
    public void setErrorCode(String errorCode) { this.errorCode = errorCode; }

    public String getErrorMessage() { return errorMessage; }
    public void setErrorMessage(String errorMessage) { this.errorMessage = errorMessage; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }

    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
