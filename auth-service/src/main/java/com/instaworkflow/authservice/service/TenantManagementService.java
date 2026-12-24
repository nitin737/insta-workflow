package com.instaworkflow.authservice.service;

import com.instaworkflow.authservice.model.ApiKey;
import com.instaworkflow.authservice.model.Tenant;
import com.instaworkflow.authservice.repository.ApiKeyRepository;
import com.instaworkflow.authservice.repository.TenantRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

@Service
public class TenantManagementService {

    private final TenantRepository tenantRepository;
    private final ApiKeyRepository apiKeyRepository;

    public TenantManagementService(TenantRepository tenantRepository, ApiKeyRepository apiKeyRepository) {
        this.tenantRepository = tenantRepository;
        this.apiKeyRepository = apiKeyRepository;
    }

    @Transactional(readOnly = true)
    public Tenant getTenant(Long tenantId) {
        return tenantRepository.findById(tenantId)
                .orElseThrow(() -> new NoSuchElementException("Tenant not found: " + tenantId));
    }

    @Transactional(readOnly = true)
    public List<Tenant> listTenants() {
        return tenantRepository.findAll();
    }

    @Transactional(readOnly = true)
    public List<ApiKey> listApiKeys(Long tenantId) {
        return apiKeyRepository.findAllByTenantIdOrderByCreatedAtDesc(tenantId);
    }

    @Transactional
    public CreatedTenant createTenant(String name, String tier, Set<String> roles, Set<String> scopes, String initialLabel, String explicitRawKey) {
        String trimmedName = name != null ? name.trim() : "";
        if (trimmedName.isEmpty()) {
            throw new IllegalArgumentException("Tenant name must not be blank");
        }
        if (tenantRepository.existsByName(trimmedName)) {
            throw new IllegalArgumentException("Tenant with name '" + trimmedName + "' already exists");
        }

        Tenant tenant = new Tenant();
        tenant.setName(trimmedName);
        tenant.setTier(normalizeTier(tier));
        tenant.setActive(true);
        tenant.setRoles(roles != null && !roles.isEmpty() ? normalizeAuthorities(roles, "role") : Tenant.DEFAULT_ROLES);
        tenant.setScopes(scopes != null && !scopes.isEmpty() ? normalizeAuthorities(scopes, "scope") : Tenant.DEFAULT_SCOPES);

        String rawKey = (explicitRawKey != null && !explicitRawKey.isBlank())
                ? explicitRawKey.trim()
                : CryptoUtils.generateApiKey();
        String keyHash = CryptoUtils.sha256Hex(rawKey);
        tenant.setApiKeyHash(keyHash);
        tenant = tenantRepository.save(tenant);

        ApiKey apiKey = new ApiKey();
        apiKey.setTenant(tenant);
        apiKey.setKeyHash(keyHash);
        apiKey.setKeyPrefix(CryptoUtils.extractPrefix(rawKey));
        apiKey.setLabel(initialLabel != null && !initialLabel.isBlank() ? initialLabel.trim() : "default");
        apiKey.setRevoked(false);
        apiKey = apiKeyRepository.save(apiKey);

        return new CreatedTenant(tenant, apiKey, rawKey);
    }

    @Transactional
    public Tenant updateTenant(Long tenantId, String tier, Boolean active, Set<String> roles, Set<String> scopes) {
        Tenant tenant = getTenant(tenantId);
        if (tier != null && !tier.isBlank()) {
            tenant.setTier(normalizeTier(tier));
        }
        if (active != null) {
            tenant.setActive(active);
        }
        if (roles != null && !roles.isEmpty()) {
            tenant.setRoles(normalizeAuthorities(roles, "role"));
        }
        if (scopes != null) {
            tenant.setScopes(normalizeAuthorities(scopes, "scope"));
        }
        return tenantRepository.save(tenant);
    }

    @Transactional
    public IssuedApiKey rotatePrimaryApiKey(Long tenantId, String label) {
        Tenant tenant = getTenant(tenantId);
        if (!tenant.isActive()) {
            throw new IllegalStateException("Tenant is inactive");
        }

        List<ApiKey> activeKeys = apiKeyRepository.findAllByTenantIdAndRevokedFalse(tenantId);
        for (ApiKey existing : activeKeys) {
            existing.setRevoked(true);
        }
        apiKeyRepository.saveAll(activeKeys);

        String rawKey = CryptoUtils.generateApiKey();
        String keyHash = CryptoUtils.sha256Hex(rawKey);

        tenant.setApiKeyHash(keyHash);
        tenantRepository.save(tenant);

        ApiKey apiKey = new ApiKey();
        apiKey.setTenant(tenant);
        apiKey.setKeyHash(keyHash);
        apiKey.setKeyPrefix(CryptoUtils.extractPrefix(rawKey));
        apiKey.setLabel(label != null && !label.isBlank() ? label.trim() : "rotated");
        apiKey.setRevoked(false);
        apiKey = apiKeyRepository.save(apiKey);

        return new IssuedApiKey(apiKey, rawKey);
    }

    @Transactional
    public IssuedApiKey issueAdditionalApiKey(Long tenantId, String label, Instant expiresAt) {
        Tenant tenant = getTenant(tenantId);
        if (!tenant.isActive()) {
            throw new IllegalStateException("Tenant is inactive");
        }
        if (expiresAt != null && !expiresAt.isAfter(Instant.now())) {
            throw new IllegalArgumentException("expiresAt must be in the future");
        }
        String rawKey = CryptoUtils.generateApiKey();
        String keyHash = CryptoUtils.sha256Hex(rawKey);

        ApiKey apiKey = new ApiKey();
        apiKey.setTenant(tenant);
        apiKey.setKeyHash(keyHash);
        apiKey.setKeyPrefix(CryptoUtils.extractPrefix(rawKey));
        apiKey.setLabel(label != null && !label.isBlank() ? label.trim() : "additional");
        apiKey.setExpiresAt(expiresAt);
        apiKey.setRevoked(false);
        apiKey = apiKeyRepository.save(apiKey);

        return new IssuedApiKey(apiKey, rawKey);
    }

    @Transactional
    public void revokeApiKey(Long tenantId, UUID keyId) {
        ApiKey apiKey = apiKeyRepository.findByIdAndTenantId(keyId, tenantId)
                .orElseThrow(() -> new NoSuchElementException("API key not found: " + keyId));
        apiKey.setRevoked(true);
        apiKeyRepository.save(apiKey);

        Tenant tenant = apiKey.getTenant();
        if (tenant.getApiKeyHash() != null && tenant.getApiKeyHash().equals(apiKey.getKeyHash())) {
            tenant.setApiKeyHash(null);
            tenantRepository.save(tenant);
        }
    }

    private String normalizeTier(String tier) {
        if (tier == null || tier.isBlank()) {
            return "free";
        }
        String normalized = tier.trim().toLowerCase(Locale.ROOT);
        return switch (normalized) {
            case "free", "pro", "enterprise" -> normalized;
            default -> throw new IllegalArgumentException("Invalid tier '" + tier + "'. Allowed: free, pro, enterprise");
        };
    }

    private Set<String> normalizeAuthorities(Set<String> values, String kind) {
        Set<String> normalized = new LinkedHashSet<>();
        for (String value : values) {
            if (value == null) {
                continue;
            }
            String trimmed = value.trim();
            if (trimmed.isEmpty() || trimmed.chars().anyMatch(Character::isWhitespace)) {
                throw new IllegalArgumentException("Invalid " + kind + " value: '" + value + "'");
            }
            normalized.add(trimmed);
        }
        return normalized;
    }

    public record CreatedTenant(Tenant tenant, ApiKey apiKey, String rawApiKey) {}
    public record IssuedApiKey(ApiKey apiKey, String rawApiKey) {}
}
