package com.instaworkflow.resumeapi.service;

import com.instaworkflow.resumeapi.model.GenerationJobStatus;
import com.instaworkflow.resumeapi.repository.GenerationJobRepository;
import com.instaworkflow.resumeapi.repository.ResumeDataRepository;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.Map;

@Service
public class TenantService {

    private final ResumeDataRepository resumeDataRepository;
    private final GenerationJobRepository generationJobRepository;

    public TenantService(ResumeDataRepository resumeDataRepository,
                         GenerationJobRepository generationJobRepository) {
        this.resumeDataRepository = resumeDataRepository;
        this.generationJobRepository = generationJobRepository;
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
