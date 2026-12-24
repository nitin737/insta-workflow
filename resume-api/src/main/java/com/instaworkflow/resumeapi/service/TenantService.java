package com.instaworkflow.resumeapi.service;

import com.instaworkflow.resumeapi.model.GenerationJobStatus;
import com.instaworkflow.resumeapi.repository.GenerationJobRepository;
import com.instaworkflow.resumeapi.repository.ResumeDataRepository;
import com.instaworkflow.resumeapi.security.AuthenticatedTenant;
import com.instaworkflow.resumeapi.security.RateLimitFilter;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.Map;

@Service
public class TenantService {

    private final ResumeDataRepository resumeDataRepository;
    private final GenerationJobRepository generationJobRepository;
    private final RateLimitFilter rateLimitFilter;

    public TenantService(ResumeDataRepository resumeDataRepository,
                         GenerationJobRepository generationJobRepository,
                         RateLimitFilter rateLimitFilter) {
        this.resumeDataRepository = resumeDataRepository;
        this.generationJobRepository = generationJobRepository;
        this.rateLimitFilter = rateLimitFilter;
    }

    public Map<String, Object> getTenantProfile(AuthenticatedTenant tenant) {
        Map<String, Object> profile = new LinkedHashMap<>();
        profile.put("id", tenant.tenantId());
        profile.put("name", tenant.name());
        profile.put("tier", tenant.tier());
        profile.put("roles", tenant.roles());
        profile.put("scopes", tenant.scopes());
        profile.put("rateLimitPerMinute", rateLimitFilter.resolveLimitForTier(tenant.tier()));
        return profile;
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
}
