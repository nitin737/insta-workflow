package com.instaworkflow.resumeapi.service;

import com.instaworkflow.resumeapi.model.GenerationJobStatus;
import com.instaworkflow.resumeapi.model.Tenant;
import com.instaworkflow.resumeapi.repository.GenerationJobRepository;
import com.instaworkflow.resumeapi.repository.ResumeDataRepository;
import com.instaworkflow.resumeapi.repository.TenantRepository;
import com.instaworkflow.resumeapi.security.RateLimitFilter;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;

@Service
public class TenantService {

    private final TenantRepository tenantRepository;
    private final ResumeDataRepository resumeDataRepository;
    private final GenerationJobRepository generationJobRepository;
    private final RateLimitFilter rateLimitFilter;
    private final SecureRandom secureRandom = new SecureRandom();

    public TenantService(TenantRepository tenantRepository,
                         ResumeDataRepository resumeDataRepository,
                         GenerationJobRepository generationJobRepository,
                         RateLimitFilter rateLimitFilter) {
        this.tenantRepository = tenantRepository;
        this.resumeDataRepository = resumeDataRepository;
        this.generationJobRepository = generationJobRepository;
        this.rateLimitFilter = rateLimitFilter;
    }

    public Map<String, Object> getTenantProfile(Tenant tenant) {
        Map<String, Object> profile = new LinkedHashMap<>();
        profile.put("id", tenant.getId());
        profile.put("name", tenant.getName());
        profile.put("tier", tenant.getTier());
        profile.put("rateLimitPerMinute", rateLimitFilter.resolveLimitForTier(tenant.getTier()));
        profile.put("createdAt", tenant.getCreatedAt());
        return profile;
    }

    public String rotateApiKey(Tenant tenant) {
        byte[] randomBytes = new byte[32];
        secureRandom.nextBytes(randomBytes);
        String newRawKey = "rapi_" + Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes);
        tenant.setApiKeyHash(sha256Hex(newRawKey));
        tenantRepository.save(tenant);
        return newRawKey;
    }

    public Map<String, Object> getUsageStats(Long tenantId) {
        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("savedResumes", resumeDataRepository.countByTenantId(tenantId));
        stats.put("totalJobs", generationJobRepository.countByTenantId(tenantId));

        Map<String, Long> jobsByStatus = new LinkedHashMap<>();
        for (GenerationJobStatus status : GenerationJobStatus.values()) {
            jobsByStatus.put(status.name(), generationJobRepository.countByTenantIdAndStatus(tenantId, status));
        }
        stats.put("jobsByStatus", jobsByStatus);
        return stats;
    }

    private String sha256Hex(String input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] encoded = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(encoded.length * 2);
            for (byte b : encoded) {
                String h = Integer.toHexString(0xff & b);
                if (h.length() == 1) {
                    hex.append('0');
                }
                hex.append(h);
            }
            return hex.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 algorithm not available", e);
        }
    }
}
