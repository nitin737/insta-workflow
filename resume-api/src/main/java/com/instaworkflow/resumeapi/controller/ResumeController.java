package com.instaworkflow.resumeapi.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.instaworkflow.resumeapi.exception.ResourceNotFoundException;
import com.instaworkflow.resumeapi.model.*;
import com.instaworkflow.resumeapi.security.AuthenticatedTenant;
import com.instaworkflow.resumeapi.service.AsyncGenerationService;
import com.instaworkflow.resumeapi.service.ResumeAnalysisService;
import com.instaworkflow.resumeapi.service.ResumeExportService;
import com.instaworkflow.resumeapi.service.ResumeService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;

@RestController
@RequestMapping("/api/v1/resumes")
@Tag(name = "Resume API", description = "Endpoints for managing, previewing, exporting, analyzing, and generating resumes")
public class ResumeController {

    private final ResumeService resumeService;
    private final AsyncGenerationService asyncGenerationService;
    private final ResumeExportService resumeExportService;
    private final ResumeAnalysisService resumeAnalysisService;

    public ResumeController(ResumeService resumeService,
                            AsyncGenerationService asyncGenerationService,
                            ResumeExportService resumeExportService,
                            ResumeAnalysisService resumeAnalysisService) {
        this.resumeService = resumeService;
        this.asyncGenerationService = asyncGenerationService;
        this.resumeExportService = resumeExportService;
        this.resumeAnalysisService = resumeAnalysisService;
    }

    @PostMapping
    @Operation(summary = "Generate a resume PDF", description = "Generates a resume PDF synchronously from the provided request data")
    public CompletableFuture<ResponseEntity<byte[]>> generate(@Valid @RequestBody GenerateRequest request) {
        return resumeService.generatePdf(request.templateId(), request.data(), request.engine(), request.theme())
                .thenApply(pdfBytes -> ResponseEntity.ok()
                        .contentType(MediaType.APPLICATION_PDF)
                        .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"resume.pdf\"")
                        .body(pdfBytes));
    }

    @PostMapping(value = "/preview", produces = MediaType.TEXT_HTML_VALUE)
    @Operation(summary = "Render HTML preview", description = "Renders fast HTML preview without PDF compilation")
    public ResponseEntity<String> preview(@Valid @RequestBody GenerateRequest request) {
        String html = resumeService.renderHtmlPreview(request.templateId(), request.data(), request.theme());
        return ResponseEntity.ok()
                .contentType(MediaType.TEXT_HTML)
                .body(html);
    }

    @GetMapping
    @Operation(summary = "List saved resumes", description = "Lists saved resumes for the authenticated tenant with pagination")
    public Page<ResumeSummary> listResumes(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            Authentication authentication) {
        AuthenticatedTenant tenant = AuthenticatedTenant.fromAuthentication(authentication);
        int safeSize = Math.min(Math.max(size, 1), 100);
        return resumeService.listResumes(tenant.tenantId(), PageRequest.of(Math.max(page, 0), safeSize));
    }

    @PostMapping("/data")
    @Operation(summary = "Save resume data", description = "Saves resume data payload for the authenticated tenant")
    public ResponseEntity<Map<String, UUID>> saveResumeData(
            @RequestBody JsonNode payload,
            @RequestParam(required = false) String title,
            @RequestParam(required = false) String defaultTemplateId,
            Authentication authentication) {
        AuthenticatedTenant tenant = AuthenticatedTenant.fromAuthentication(authentication);
        UUID id = resumeService.saveResumeData(tenant.tenantId(), payload, title, defaultTemplateId, null);
        return ResponseEntity.ok(Map.of("id", id));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get resume data", description = "Retrieves previously saved resume data by ID")
    public ResponseEntity<JsonNode> getResumeData(@PathVariable UUID id, Authentication authentication) {
        AuthenticatedTenant tenant = AuthenticatedTenant.fromAuthentication(authentication);
        return resumeService.getResumeData(id, tenant.tenantId())
                .map(resumeData -> ResponseEntity.ok(resumeData.getJsonPayload()))
                .orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update resume data", description = "Updates an existing resume data record and snapshots the previous version")
    public ResponseEntity<Void> updateResumeData(
            @PathVariable UUID id,
            @RequestBody JsonNode payload,
            Authentication authentication) {
        AuthenticatedTenant tenant = AuthenticatedTenant.fromAuthentication(authentication);
        resumeService.updateResumeData(id, tenant.tenantId(), payload);
        return ResponseEntity.ok().build();
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete resume data", description = "Deletes a saved resume and its version history")
    public ResponseEntity<Void> deleteResumeData(@PathVariable UUID id, Authentication authentication) {
        AuthenticatedTenant tenant = AuthenticatedTenant.fromAuthentication(authentication);
        resumeService.deleteResumeData(id, tenant.tenantId());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/clone")
    @Operation(summary = "Clone a saved resume", description = "Creates a copy of an existing saved resume")
    public ResponseEntity<Map<String, UUID>> cloneResume(
            @PathVariable UUID id,
            @RequestParam(required = false) String title,
            Authentication authentication) {
        AuthenticatedTenant tenant = AuthenticatedTenant.fromAuthentication(authentication);
        UUID cloneId = resumeService.cloneResume(id, tenant.tenantId(), title);
        return ResponseEntity.ok(Map.of("id", cloneId));
    }

    @GetMapping("/{id}/versions")
    @Operation(summary = "List resume versions", description = "Lists previous snapshots for a saved resume")
    public List<ResumeVersionInfo> listVersions(@PathVariable UUID id, Authentication authentication) {
        AuthenticatedTenant tenant = AuthenticatedTenant.fromAuthentication(authentication);
        return resumeService.listVersions(id, tenant.tenantId());
    }

    @PostMapping("/{id}/versions/{version}/restore")
    @Operation(summary = "Restore a resume version", description = "Restores a saved resume to a previous version snapshot")
    public ResponseEntity<JsonNode> restoreVersion(
            @PathVariable UUID id,
            @PathVariable Integer version,
            Authentication authentication) {
        AuthenticatedTenant tenant = AuthenticatedTenant.fromAuthentication(authentication);
        ResumeData restored = resumeService.restoreVersion(id, tenant.tenantId(), version);
        return ResponseEntity.ok(restored.getJsonPayload());
    }

    @PostMapping("/{id}/generate")
    @Operation(summary = "Generate resume from saved data", description = "Generates a resume PDF using previously saved data and optional theme overrides")
    public CompletableFuture<ResponseEntity<byte[]>> generateFromSaved(
            @PathVariable UUID id,
            @RequestParam(required = false) String templateId,
            @RequestParam(required = false) EngineType engine,
            @RequestBody(required = false) GenerateFromSavedRequest overrides,
            Authentication authentication) {
        AuthenticatedTenant tenant = AuthenticatedTenant.fromAuthentication(authentication);
        ResumeData resumeData = resumeService.getResumeData(id, tenant.tenantId())
                .orElseThrow(() -> new ResourceNotFoundException("Resume not found: " + id));

        String resolvedTemplate = firstNonBlank(
                templateId,
                overrides != null ? overrides.templateId() : null,
                resumeData.getDefaultTemplateId()
        );
        if (resolvedTemplate == null || resolvedTemplate.isBlank()) {
            throw new IllegalArgumentException("templateId is required when no default template is saved");
        }

        EngineType resolvedEngine = engine != null
                ? engine
                : (overrides != null && overrides.engine() != null ? overrides.engine() : EngineType.HTML);

        Map<String, String> resolvedTheme = overrides != null && !overrides.theme().isEmpty()
                ? overrides.theme()
                : (resumeData.getDefaultTheme() != null ? resumeData.getDefaultTheme() : Collections.emptyMap());

        return resumeService.generatePdf(resolvedTemplate, resumeData.getJsonPayload(), resolvedEngine, resolvedTheme)
                .thenApply(pdfBytes -> ResponseEntity.ok()
                        .contentType(MediaType.APPLICATION_PDF)
                        .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"resume.pdf\"")
                        .body(pdfBytes));
    }

    @PostMapping("/generate-async")
    @Operation(summary = "Generate resume asynchronously", description = "Creates a tracked async generation job and dispatches results to the validated webhook")
    public ResponseEntity<AsyncJobResponse> generateAsync(
            @Valid @RequestBody AsyncGenerateRequest request,
            Authentication authentication) {
        AuthenticatedTenant tenant = AuthenticatedTenant.fromAuthentication(authentication);
        GenerationJob job = asyncGenerationService.createJob(tenant.tenantId(), request);
        asyncGenerationService.processJob(job.getId(), request);
        return ResponseEntity.accepted().body(new AsyncJobResponse(job.getId(), job.getStatus()));
    }

    @PostMapping("/export")
    @Operation(summary = "Export resume payload", description = "Exports resume JSON to markdown, text (ATS), or jsonresume format")
    public ResponseEntity<String> exportPayload(
            @RequestBody JsonNode payload,
            @RequestParam(defaultValue = "markdown") String format) {
        ResumeExportService.ExportResult result = resumeExportService.export(payload, format);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_TYPE, result.contentType())
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + result.filename() + "\"")
                .body(result.content());
    }

    @GetMapping("/{id}/export")
    @Operation(summary = "Export saved resume", description = "Exports a saved resume to markdown, text (ATS), or jsonresume format")
    public ResponseEntity<String> exportSaved(
            @PathVariable UUID id,
            @RequestParam(defaultValue = "markdown") String format,
            Authentication authentication) {
        AuthenticatedTenant tenant = AuthenticatedTenant.fromAuthentication(authentication);
        ResumeData resumeData = resumeService.getResumeData(id, tenant.tenantId())
                .orElseThrow(() -> new ResourceNotFoundException("Resume not found: " + id));
        ResumeExportService.ExportResult result = resumeExportService.export(resumeData.getJsonPayload(), format);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_TYPE, result.contentType())
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + result.filename() + "\"")
                .body(result.content());
    }

    @PostMapping("/analyze/ats")
    @Operation(summary = "Analyze ATS readiness", description = "Computes a deterministic ATS readiness score and suggestions for a resume JSON payload")
    public ResumeAnalysisService.AtsReport analyzeAtsPayload(@RequestBody JsonNode payload) {
        return resumeAnalysisService.analyzeAts(payload);
    }

    @GetMapping("/{id}/analyze/ats")
    @Operation(summary = "Analyze saved resume ATS readiness", description = "Computes ATS readiness for a saved resume")
    public ResumeAnalysisService.AtsReport analyzeAtsSaved(@PathVariable UUID id, Authentication authentication) {
        AuthenticatedTenant tenant = AuthenticatedTenant.fromAuthentication(authentication);
        ResumeData resumeData = resumeService.getResumeData(id, tenant.tenantId())
                .orElseThrow(() -> new ResourceNotFoundException("Resume not found: " + id));
        return resumeAnalysisService.analyzeAts(resumeData.getJsonPayload());
    }

    @PostMapping("/analyze/match")
    @Operation(summary = "Match resume against job description", description = "Computes keyword overlap between a resume payload and a target job description")
    public ResumeAnalysisService.KeywordMatchReport matchPayload(@RequestBody MatchRequest request) {
        return resumeAnalysisService.matchJobDescription(request.data(), request.jobDescription());
    }

    @PostMapping("/{id}/analyze/match")
    @Operation(summary = "Match saved resume against job description", description = "Computes keyword overlap between a saved resume and a target job description")
    public ResumeAnalysisService.KeywordMatchReport matchSaved(
            @PathVariable UUID id,
            @RequestBody JobDescriptionRequest request,
            Authentication authentication) {
        AuthenticatedTenant tenant = AuthenticatedTenant.fromAuthentication(authentication);
        ResumeData resumeData = resumeService.getResumeData(id, tenant.tenantId())
                .orElseThrow(() -> new ResourceNotFoundException("Resume not found: " + id));
        return resumeAnalysisService.matchJobDescription(resumeData.getJsonPayload(), request.jobDescription());
    }

    @GetMapping(value = "/schema", produces = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Get resume schema", description = "Retrieves the JSON schema for resume data validation")
    public ResponseEntity<Resource> getSchema() {
        Resource resource = new ClassPathResource("resume-schema.json");
        if (resource.exists()) {
            return ResponseEntity.ok().body(resource);
        } else {
            return ResponseEntity.notFound().build();
        }
    }

    private String firstNonBlank(String... values) {
        for (String v : values) {
            if (v != null && !v.isBlank()) {
                return v;
            }
        }
        return null;
    }

    public record MatchRequest(JsonNode data, String jobDescription) {}
    public record JobDescriptionRequest(String jobDescription) {}
}
