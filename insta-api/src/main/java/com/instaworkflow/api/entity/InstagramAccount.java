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
@Table(name = "instagram_accounts",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_ig_accounts_tenant_ig_user",
                columnNames = {"tenant_id", "ig_user_id"}),
        indexes = @Index(name = "idx_ig_accounts_tenant_id", columnList = "tenant_id"))
public class InstagramAccount {

    @Id
    @Column(nullable = false)
    private UUID id;

    @Column(name = "tenant_id", nullable = false)
    private Long tenantId;

    @Column(name = "ig_user_id", nullable = false, length = 128)
    private String igUserId;

    @Column(nullable = false, length = 128)
    private String handle;

    @Column(name = "display_name", length = 255)
    private String displayName;

    @Column(name = "encrypted_access_token", columnDefinition = "TEXT")
    private String encryptedAccessToken;

    @Column(name = "token_expires_at")
    private Instant tokenExpiresAt;

    @Column(name = "token_updated_at")
    private Instant tokenUpdatedAt;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private InstagramAccountStoredStatus status = InstagramAccountStoredStatus.ACTIVE;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public InstagramAccount() {}

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public Long getTenantId() {
        return tenantId;
    }

    public void setTenantId(Long tenantId) {
        this.tenantId = tenantId;
    }

    public String getIgUserId() {
        return igUserId;
    }

    public void setIgUserId(String igUserId) {
        this.igUserId = igUserId;
    }

    public String getHandle() {
        return handle;
    }

    public void setHandle(String handle) {
        this.handle = handle;
    }

    public String getDisplayName() {
        return displayName;
    }

    public void setDisplayName(String displayName) {
        this.displayName = displayName;
    }

    public String getEncryptedAccessToken() {
        return encryptedAccessToken;
    }

    public void setEncryptedAccessToken(String encryptedAccessToken) {
        this.encryptedAccessToken = encryptedAccessToken;
    }

    public Instant getTokenExpiresAt() {
        return tokenExpiresAt;
    }

    public void setTokenExpiresAt(Instant tokenExpiresAt) {
        this.tokenExpiresAt = tokenExpiresAt;
    }

    public Instant getTokenUpdatedAt() {
        return tokenUpdatedAt;
    }

    public void setTokenUpdatedAt(Instant tokenUpdatedAt) {
        this.tokenUpdatedAt = tokenUpdatedAt;
    }

    public InstagramAccountStoredStatus getStatus() {
        return status;
    }

    public void setStatus(InstagramAccountStoredStatus status) {
        this.status = status;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(Instant updatedAt) {
        this.updatedAt = updatedAt;
    }

    public boolean isTokenConfigured() {
        return encryptedAccessToken != null && !encryptedAccessToken.isBlank();
    }

    @Override
    public String toString() {
        return "InstagramAccount{"
                + "id=" + id
                + ", tenantId=" + tenantId
                + ", igUserId='" + igUserId + '\''
                + ", handle='" + handle + '\''
                + ", displayName='" + displayName + '\''
                + ", status=" + status
                + ", tokenConfigured=" + isTokenConfigured()
                + ", tokenExpiresAt=" + tokenExpiresAt
                + ", tokenUpdatedAt=" + tokenUpdatedAt
                + ", createdAt=" + createdAt
                + ", updatedAt=" + updatedAt
                + '}';
    }
}
