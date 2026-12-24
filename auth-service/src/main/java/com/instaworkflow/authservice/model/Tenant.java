package com.instaworkflow.authservice.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.Set;

@Entity
@Table(name = "tenants")
public class Tenant {

    public static final Set<String> DEFAULT_ROLES = Set.of("ROLE_TENANT");
    public static final Set<String> DEFAULT_SCOPES = Set.of(
            "resume:read",
            "resume:write",
            "carousel:read",
            "carousel:generate",
            "analytics:read",
            "analytics:write",
            "discovery:write"
    );

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String name;

    /**
     * Legacy column retained nullable so existing resume-api `tenants` rows
     * can be queried/migrated cleanly without breaking schema compatibility.
     */
    @Column(name = "api_key_hash", unique = true)
    private String apiKeyHash;

    @Column(nullable = false)
    private String tier = "free";

    @Column(nullable = false)
    private boolean active = true;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "tenant_roles", joinColumns = @JoinColumn(name = "tenant_id"))
    @Column(name = "role", nullable = false)
    private Set<String> roles = new LinkedHashSet<>(DEFAULT_ROLES);

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "tenant_scopes", joinColumns = @JoinColumn(name = "tenant_id"))
    @Column(name = "scope", nullable = false)
    private Set<String> scopes = new LinkedHashSet<>(DEFAULT_SCOPES);

    @Column(name = "created_at", updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        if (createdAt == null) {
            createdAt = now;
        }
        updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getApiKeyHash() {
        return apiKeyHash;
    }

    public void setApiKeyHash(String apiKeyHash) {
        this.apiKeyHash = apiKeyHash;
    }

    public String getTier() {
        return tier;
    }

    public void setTier(String tier) {
        this.tier = tier;
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    public Set<String> getRoles() {
        return roles;
    }

    public void setRoles(Set<String> roles) {
        this.roles = roles != null ? new LinkedHashSet<>(roles) : new LinkedHashSet<>();
    }

    public Set<String> getScopes() {
        return scopes;
    }

    public void setScopes(Set<String> scopes) {
        this.scopes = scopes != null ? new LinkedHashSet<>(scopes) : new LinkedHashSet<>();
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
}
