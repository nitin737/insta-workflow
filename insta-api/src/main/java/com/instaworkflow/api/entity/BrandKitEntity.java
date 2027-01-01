package com.instaworkflow.api.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "brand_kits", indexes = {
        @Index(name = "idx_brand_kits_tenant_updated", columnList = "tenant_id, updated_at"),
        @Index(name = "idx_brand_kits_ig_account", columnList = "instagram_account_id"),
        @Index(name = "idx_brand_kits_threads_account", columnList = "threads_account_id")
})
public class BrandKitEntity {

    @Id
    @Column(length = 128, nullable = false)
    private String id;

    @Column(name = "tenant_id", nullable = false)
    private Long tenantId;

    @Column(name = "instagram_account_id")
    private UUID instagramAccountId;

    @Column(name = "threads_account_id")
    private UUID threadsAccountId;

    @Column(nullable = false)
    private Integer version = 1;

    @Column(nullable = false, length = 255)
    private String name;

    @Column(nullable = false, length = 128)
    private String handle;

    @Column(nullable = false, length = 8)
    private String initials;

    @Column(name = "logo_data_url", columnDefinition = "TEXT")
    private String logoDataUrl;

    @Column(nullable = false, length = 16)
    private String accent;

    @Column(name = "secondary_accent", nullable = false, length = 16)
    private String secondaryAccent;

    @Column(name = "bg_hex", nullable = false, length = 16)
    private String bgHex;

    @Column(name = "surface_hex", nullable = false, length = 16)
    private String surfaceHex;

    @Column(name = "bg_style", nullable = false, length = 32)
    private String bgStyle;

    @Column(name = "font_pair", nullable = false, length = 32)
    private String fontPair;

    @Column(name = "theme_preset", nullable = false, length = 32)
    private String themePreset = "obsidian-bento";

    @Column(name = "cta_footer", columnDefinition = "TEXT", nullable = false)
    private String ctaFooter = "";

    @Column(name = "is_default", nullable = false)
    private boolean isDefault;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public BrandKitEntity() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public Long getTenantId() { return tenantId; }
    public void setTenantId(Long tenantId) { this.tenantId = tenantId; }

    public UUID getInstagramAccountId() { return instagramAccountId; }
    public void setInstagramAccountId(UUID instagramAccountId) { this.instagramAccountId = instagramAccountId; }

    public UUID getThreadsAccountId() { return threadsAccountId; }
    public void setThreadsAccountId(UUID threadsAccountId) { this.threadsAccountId = threadsAccountId; }

    public Integer getVersion() { return version; }
    public void setVersion(Integer version) { this.version = version; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getHandle() { return handle; }
    public void setHandle(String handle) { this.handle = handle; }

    public String getInitials() { return initials; }
    public void setInitials(String initials) { this.initials = initials; }

    public String getLogoDataUrl() { return logoDataUrl; }
    public void setLogoDataUrl(String logoDataUrl) { this.logoDataUrl = logoDataUrl; }

    public String getAccent() { return accent; }
    public void setAccent(String accent) { this.accent = accent; }

    public String getSecondaryAccent() { return secondaryAccent; }
    public void setSecondaryAccent(String secondaryAccent) { this.secondaryAccent = secondaryAccent; }

    public String getBgHex() { return bgHex; }
    public void setBgHex(String bgHex) { this.bgHex = bgHex; }

    public String getSurfaceHex() { return surfaceHex; }
    public void setSurfaceHex(String surfaceHex) { this.surfaceHex = surfaceHex; }

    public String getBgStyle() { return bgStyle; }
    public void setBgStyle(String bgStyle) { this.bgStyle = bgStyle; }

    public String getFontPair() { return fontPair; }
    public void setFontPair(String fontPair) { this.fontPair = fontPair; }

    public String getThemePreset() { return themePreset; }
    public void setThemePreset(String themePreset) { this.themePreset = themePreset; }

    public String getCtaFooter() { return ctaFooter; }
    public void setCtaFooter(String ctaFooter) { this.ctaFooter = ctaFooter; }

    public boolean isDefault() { return isDefault; }
    public void setDefault(boolean isDefault) { this.isDefault = isDefault; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }

    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
