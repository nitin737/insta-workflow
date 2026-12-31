package com.instaworkflow.api.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.entity.CarouselDraftEntity;
import com.instaworkflow.api.repository.CarouselDraftRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.instaworkflow.api.util.TimestampParser;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

@RestController
@CrossOrigin(origins = "*")
@RequestMapping("/api/v1/drafts")
public class DraftController {

    private static final long DEFAULT_TENANT_ID = 1L;
    private static final int MAX_ID_LENGTH = 128;
    private static final Set<String> VALID_SOURCES = Set.of("classic", "auto", "imported");
    private static final Set<String> VALID_ASPECT_RATIOS = Set.of("1:1", "4:5");

    private final CarouselDraftRepository draftRepository;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public DraftController(CarouselDraftRepository draftRepository) {
        this.draftRepository = draftRepository;
    }

    @GetMapping
    public List<DraftResponse> listDrafts() {
        return draftRepository.findByTenantIdOrderByUpdatedAtDesc(DEFAULT_TENANT_ID)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> getDraft(@PathVariable String id) {
        Optional<CarouselDraftEntity> entity = draftRepository.findByIdAndTenantId(id, DEFAULT_TENANT_ID);
        if (entity.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "Draft '" + id + "' was not found."));
        }
        return ResponseEntity.ok(toResponse(entity.get()));
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> upsertDraft(@PathVariable String id, @RequestBody(required = false) DraftUpsertRequest request) {
        if (id == null || id.isBlank() || id.length() > MAX_ID_LENGTH) {
            return ResponseEntity.badRequest().body(Map.of("error", "Draft 'id' must be non-blank and at most 128 characters."));
        }
        if (request == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "Request body is required."));
        }
        if (request.name() == null || request.name().isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Draft 'name' is required."));
        }
        String source = request.source() == null ? "classic" : request.source().trim();
        if (!VALID_SOURCES.contains(source)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Draft 'source' must be one of: classic, auto, imported."));
        }
        String aspectRatio = request.aspectRatio() == null || request.aspectRatio().isBlank()
                ? "1:1"
                : request.aspectRatio().trim();
        if (!VALID_ASPECT_RATIOS.contains(aspectRatio)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Draft 'aspectRatio' must be '1:1' or '4:5'."));
        }
        if (!(request.data() instanceof Map<?, ?>)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Draft 'data' must be a JSON object."));
        }

        final String dataJson;
        try {
            dataJson = objectMapper.writeValueAsString(request.data());
        } catch (Exception ex) {
            return ResponseEntity.badRequest().body(Map.of("error", "Draft 'data' could not be serialized as JSON."));
        }

        Optional<CarouselDraftEntity> existing = draftRepository.findByIdAndTenantId(id, DEFAULT_TENANT_ID);
        // Guard against cross-tenant ID collisions even while running single-tenant
        if (existing.isEmpty() && draftRepository.existsById(id)) {
            return ResponseEntity.status(409).body(Map.of("error", "Draft id is already in use."));
        }

        Instant now = Instant.now();
        final Instant createdAt;
        final Instant updatedAt;
        try {
            Instant parsedCreatedAt = TimestampParser.parseOptionalInstant(request.createdAt(), "createdAt");
            createdAt = parsedCreatedAt != null
                    ? parsedCreatedAt
                    : existing.map(CarouselDraftEntity::getCreatedAt).orElse(now);
            Instant parsedUpdatedAt = TimestampParser.parseOptionalInstant(request.updatedAt(), "updatedAt");
            updatedAt = parsedUpdatedAt != null ? parsedUpdatedAt : now;
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        }

        CarouselDraftEntity entity = existing.orElseGet(CarouselDraftEntity::new);
        entity.setId(id);
        entity.setTenantId(DEFAULT_TENANT_ID);
        entity.setVersion(request.version() != null && request.version() > 0 ? request.version() : 1);
        entity.setName(request.name().trim());
        entity.setSource(source);
        entity.setTopic(request.topic() == null ? "" : request.topic().trim());
        entity.setPillar(normalizeOptional(request.pillar()));
        entity.setTone(normalizeOptional(request.tone()));
        entity.setAspectRatio(aspectRatio);
        entity.setHandle(request.handle() == null || request.handle().isBlank() ? "@golang_verse" : request.handle().trim());
        entity.setHeaderTheme(request.headerTheme() == null || request.headerTheme().isBlank() ? "classic" : request.headerTheme().trim());
        entity.setCustomFileName(normalizeOptional(request.customFileName()));
        entity.setBrandKitId(normalizeOptional(request.brandKitId()));
        entity.setDataJson(dataJson);
        entity.setCreatedAt(createdAt);
        entity.setUpdatedAt(updatedAt);

        CarouselDraftEntity saved = draftRepository.save(entity);
        return ResponseEntity.ok(toResponse(saved));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteDraft(@PathVariable String id) {
        Optional<CarouselDraftEntity> existing = draftRepository.findByIdAndTenantId(id, DEFAULT_TENANT_ID);
        if (existing.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "Draft '" + id + "' was not found."));
        }
        draftRepository.delete(existing.get());
        return ResponseEntity.noContent().build();
    }

    private DraftResponse toResponse(CarouselDraftEntity entity) {
        Map<String, Object> dataMap;
        try {
            dataMap = objectMapper.readValue(
                    entity.getDataJson(),
                    new TypeReference<Map<String, Object>>() {});
        } catch (Exception ex) {
            dataMap = Map.of();
        }
        return new DraftResponse(
                entity.getVersion(),
                entity.getId(),
                entity.getName(),
                entity.getSource(),
                entity.getTopic(),
                entity.getPillar(),
                entity.getTone(),
                entity.getAspectRatio(),
                entity.getHandle(),
                entity.getHeaderTheme(),
                entity.getCustomFileName(),
                entity.getBrandKitId(),
                dataMap,
                entity.getCreatedAt().toString(),
                entity.getUpdatedAt().toString());
    }

    private static String normalizeOptional(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    public record DraftUpsertRequest(
            Integer version,
            String name,
            String source,
            String topic,
            String pillar,
            String tone,
            String aspectRatio,
            String handle,
            String headerTheme,
            String customFileName,
            String brandKitId,
            Object data,
            String createdAt,
            String updatedAt) {}

    public record DraftResponse(
            int version,
            String id,
            String name,
            String source,
            String topic,
            String pillar,
            String tone,
            String aspectRatio,
            String handle,
            String headerTheme,
            String customFileName,
            String brandKitId,
            Map<String, Object> data,
            String createdAt,
            String updatedAt) {}
}
