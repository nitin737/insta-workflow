package com.instaworkflow.api.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "carousel_drafts", indexes = {
        @Index(name = "idx_carousel_drafts_tenant_updated", columnList = "tenant_id, updated_at")
})
public class CarouselDraftEntity {

    @Id
    @Column(length = 128, nullable = false)
    private String id;

    @Column(name = "tenant_id", nullable = false)
    private Long tenantId;

    @Column(nullable = false)
    private Integer version = 1;

    @Column(nullable = false, length = 255)
    private String name;

    @Column(nullable = false, length = 32)
    private String source;

    @Column(columnDefinition = "TEXT", nullable = false)
    private String topic = "";

    @Column(length = 128)
    private String pillar;

    @Column(length = 128)
    private String tone;

    @Column(name = "aspect_ratio", nullable = false, length = 16)
    private String aspectRatio = "1:1";

    @Column(nullable = false, length = 128)
    private String handle = "@golang_verse";

    @Column(name = "header_theme", nullable = false, length = 64)
    private String headerTheme = "classic";

    @Column(name = "custom_file_name", length = 255)
    private String customFileName;

    @Column(name = "brand_kit_id", length = 128)
    private String brandKitId;

    @Column(name = "data_json", columnDefinition = "TEXT", nullable = false)
    private String dataJson;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public CarouselDraftEntity() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public Long getTenantId() { return tenantId; }
    public void setTenantId(Long tenantId) { this.tenantId = tenantId; }

    public Integer getVersion() { return version; }
    public void setVersion(Integer version) { this.version = version; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getSource() { return source; }
    public void setSource(String source) { this.source = source; }

    public String getTopic() { return topic; }
    public void setTopic(String topic) { this.topic = topic; }

    public String getPillar() { return pillar; }
    public void setPillar(String pillar) { this.pillar = pillar; }

    public String getTone() { return tone; }
    public void setTone(String tone) { this.tone = tone; }

    public String getAspectRatio() { return aspectRatio; }
    public void setAspectRatio(String aspectRatio) { this.aspectRatio = aspectRatio; }

    public String getHandle() { return handle; }
    public void setHandle(String handle) { this.handle = handle; }

    public String getHeaderTheme() { return headerTheme; }
    public void setHeaderTheme(String headerTheme) { this.headerTheme = headerTheme; }

    public String getCustomFileName() { return customFileName; }
    public void setCustomFileName(String customFileName) { this.customFileName = customFileName; }

    public String getBrandKitId() { return brandKitId; }
    public void setBrandKitId(String brandKitId) { this.brandKitId = brandKitId; }

    public String getDataJson() { return dataJson; }
    public void setDataJson(String dataJson) { this.dataJson = dataJson; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }

    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
