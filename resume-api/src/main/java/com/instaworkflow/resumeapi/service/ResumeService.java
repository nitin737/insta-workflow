package com.instaworkflow.resumeapi.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.instaworkflow.resumeapi.exception.ResourceNotFoundException;
import com.instaworkflow.resumeapi.model.EngineType;
import com.instaworkflow.resumeapi.model.ResumeData;
import com.instaworkflow.resumeapi.model.ResumeSummary;
import com.instaworkflow.resumeapi.model.ResumeVersion;
import com.instaworkflow.resumeapi.model.ResumeVersionInfo;
import com.instaworkflow.resumeapi.repository.ResumeDataRepository;
import com.instaworkflow.resumeapi.repository.ResumeVersionRepository;
import com.instaworkflow.resumeapi.service.strategy.ResumeRendererStrategy;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;

@Service
public class ResumeService {

    private static final Logger log = LoggerFactory.getLogger(ResumeService.class);

    private final List<ResumeRendererStrategy> strategies;
    private final ValidationService validator;
    private final ResumeDataRepository resumeDataRepository;
    private final ResumeVersionRepository resumeVersionRepository;
    private final RenderCacheService renderCacheService;
    private final EngineType defaultEngine;
    private final MeterRegistry meterRegistry;

    public ResumeService(List<ResumeRendererStrategy> strategies,
                         ValidationService validator,
                         ResumeDataRepository resumeDataRepository,
                         ResumeVersionRepository resumeVersionRepository,
                         RenderCacheService renderCacheService) {
        this(strategies, validator, resumeDataRepository, resumeVersionRepository, renderCacheService, EngineType.HTML, null);
    }

    @Autowired
    public ResumeService(List<ResumeRendererStrategy> strategies,
                         ValidationService validator,
                         ResumeDataRepository resumeDataRepository,
                         ResumeVersionRepository resumeVersionRepository,
                         RenderCacheService renderCacheService,
                         @Value("${resume.default-engine:HTML}") EngineType defaultEngine,
                         @Autowired(required = false) MeterRegistry meterRegistry) {
        this.strategies = strategies;
        this.validator = validator;
        this.resumeDataRepository = resumeDataRepository;
        this.resumeVersionRepository = resumeVersionRepository;
        this.renderCacheService = renderCacheService;
        this.defaultEngine = defaultEngine != null ? defaultEngine : EngineType.HTML;
        this.meterRegistry = meterRegistry;
    }

    @Async("pdfGenerationExecutor")
    public CompletableFuture<byte[]> generatePdf(String templateId, JsonNode data, EngineType engine, Map<String, String> theme) {
        return CompletableFuture.completedFuture(generatePdfSync(templateId, data, engine, theme));
    }

    public byte[] generatePdfSync(String templateId, JsonNode data, EngineType engine, Map<String, String> theme) {
        validator.validate(data);
        EngineType effectiveEngine = engine != null ? engine : defaultEngine;
        String cacheKey = renderCacheService.computeKey(templateId, effectiveEngine, theme, data);

        Optional<byte[]> cached = renderCacheService.get(cacheKey);
        if (cached.isPresent()) {
            log.debug("Render cache hit for template '{}' ({})", templateId, effectiveEngine);
            return cached.get();
        }

        ResumeRendererStrategy strategy = findStrategy(effectiveEngine);
        Timer.Sample sample = meterRegistry != null ? Timer.start(meterRegistry) : null;
        try {
            byte[] pdfBytes = strategy.render(templateId, data, theme);
            renderCacheService.put(cacheKey, pdfBytes);
            if (sample != null) {
                sample.stop(Timer.builder("resume.render.latency")
                        .tag("engine", effectiveEngine.name())
                        .tag("outcome", "success")
                        .register(meterRegistry));
            }
            return pdfBytes;
        } catch (RuntimeException ex) {
            if (meterRegistry != null) {
                meterRegistry.counter("resume.render.errors",
                        "engine", effectiveEngine.name(),
                        "exception", ex.getClass().getSimpleName()).increment();
                if (sample != null) {
                    sample.stop(Timer.builder("resume.render.latency")
                            .tag("engine", effectiveEngine.name())
                            .tag("outcome", "error")
                            .register(meterRegistry));
                }
            }
            throw ex;
        }
    }

    public String renderHtmlPreview(String templateId, JsonNode data, Map<String, String> theme) {
        return renderHtmlPreview(templateId, data, theme, defaultEngine);
    }

    public String renderHtmlPreview(String templateId, JsonNode data, Map<String, String> theme, EngineType engine) {
        validator.validate(data);
        EngineType effectiveEngine = engine != null ? engine : defaultEngine;
        ResumeRendererStrategy strategy = findStrategy(effectiveEngine);
        return strategy.renderHtml(templateId, data, theme);
    }

    public UUID saveResumeData(Long tenantId, JsonNode payload) {
        return saveResumeData(tenantId, payload, null, null, null);
    }

    public UUID saveResumeData(Long tenantId, JsonNode payload, String title, String defaultTemplateId, Map<String, String> defaultTheme) {
        validator.validate(payload);
        ResumeData resumeData = new ResumeData();
        resumeData.setTenantId(tenantId);
        resumeData.setJsonPayload(payload);
        resumeData.setTitle(title != null && !title.isBlank() ? title : deriveTitle(payload));
        resumeData.setVersion(1);
        resumeData.setDefaultTemplateId(defaultTemplateId);
        resumeData.setDefaultTheme(defaultTheme);
        return resumeDataRepository.save(resumeData).getId();
    }

    public Page<ResumeSummary> listResumes(Long tenantId, Pageable pageable) {
        return resumeDataRepository.findAllByTenantId(tenantId, pageable)
                .map(r -> new ResumeSummary(
                        r.getId(),
                        r.getTitle(),
                        r.getVersion(),
                        r.getDefaultTemplateId(),
                        r.getCreatedAt(),
                        r.getUpdatedAt()
                ));
    }

    public Optional<ResumeData> getResumeData(UUID id, Long tenantId) {
        return resumeDataRepository.findByIdAndTenantId(id, tenantId);
    }

    @Transactional
    public void updateResumeData(UUID id, Long tenantId, JsonNode payload) {
        validator.validate(payload);
        ResumeData resumeData = resumeDataRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Resume not found: " + id));

        snapshotVersion(resumeData);
        resumeData.setJsonPayload(payload);
        resumeData.setVersion((resumeData.getVersion() != null ? resumeData.getVersion() : 1) + 1);
        if (resumeData.getTitle() == null || resumeData.getTitle().isBlank()) {
            resumeData.setTitle(deriveTitle(payload));
        }
        resumeDataRepository.save(resumeData);
    }

    @Transactional
    public void deleteResumeData(UUID id, Long tenantId) {
        ResumeData resumeData = resumeDataRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Resume not found: " + id));
        resumeVersionRepository.deleteByResumeIdAndTenantId(id, tenantId);
        resumeDataRepository.delete(resumeData);
    }

    @Transactional
    public UUID cloneResume(UUID id, Long tenantId, String newTitle) {
        ResumeData source = resumeDataRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Resume not found: " + id));
        ResumeData clone = new ResumeData();
        clone.setTenantId(tenantId);
        clone.setTitle(newTitle != null && !newTitle.isBlank()
                ? newTitle
                : (source.getTitle() != null ? source.getTitle() + " (Copy)" : "Untitled Resume (Copy)"));
        clone.setVersion(1);
        clone.setDefaultTemplateId(source.getDefaultTemplateId());
        clone.setDefaultTheme(source.getDefaultTheme());
        clone.setJsonPayload(source.getJsonPayload() != null ? source.getJsonPayload().deepCopy() : null);
        return resumeDataRepository.save(clone).getId();
    }

    public List<ResumeVersionInfo> listVersions(UUID id, Long tenantId) {
        resumeDataRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Resume not found: " + id));
        return resumeVersionRepository.findByResumeIdAndTenantIdOrderByVersionNumberDesc(id, tenantId)
                .stream()
                .map(v -> new ResumeVersionInfo(v.getId(), v.getVersionNumber(), v.getJsonPayload(), v.getCreatedAt()))
                .toList();
    }

    @Transactional
    public ResumeData restoreVersion(UUID id, Long tenantId, Integer versionNumber) {
        ResumeData resumeData = resumeDataRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Resume not found: " + id));
        ResumeVersion target = resumeVersionRepository
                .findByResumeIdAndTenantIdAndVersionNumber(id, tenantId, versionNumber)
                .orElseThrow(() -> new ResourceNotFoundException("Version " + versionNumber + " not found for resume: " + id));

        snapshotVersion(resumeData);
        resumeData.setJsonPayload(target.getJsonPayload().deepCopy());
        resumeData.setVersion((resumeData.getVersion() != null ? resumeData.getVersion() : 1) + 1);
        return resumeDataRepository.save(resumeData);
    }

    private void snapshotVersion(ResumeData resumeData) {
        ResumeVersion snapshot = new ResumeVersion();
        snapshot.setResumeId(resumeData.getId());
        snapshot.setTenantId(resumeData.getTenantId());
        snapshot.setVersionNumber(resumeData.getVersion() != null ? resumeData.getVersion() : 1);
        snapshot.setJsonPayload(resumeData.getJsonPayload() != null ? resumeData.getJsonPayload().deepCopy() : null);
        resumeVersionRepository.save(snapshot);
    }

    private ResumeRendererStrategy findStrategy(EngineType engine) {
        for (ResumeRendererStrategy strategy : strategies) {
            if (strategy.supports(engine)) {
                return strategy;
            }
        }
        throw new IllegalArgumentException("No strategy found for engine: " + engine);
    }

    private String deriveTitle(JsonNode payload) {
        if (payload != null && payload.has("basics")) {
            JsonNode basics = payload.get("basics");
            String name = basics.path("name").asText("");
            String role = basics.path("title").asText("");
            if (!name.isBlank() && !role.isBlank()) {
                return name + " - " + role;
            }
            if (!name.isBlank()) {
                return name;
            }
        }
        return "Untitled Resume";
    }
}
