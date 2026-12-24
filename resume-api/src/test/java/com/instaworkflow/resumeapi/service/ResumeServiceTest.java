package com.instaworkflow.resumeapi.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.resumeapi.exception.ResourceNotFoundException;
import com.instaworkflow.resumeapi.model.EngineType;
import com.instaworkflow.resumeapi.model.ResumeData;
import com.instaworkflow.resumeapi.model.ResumeVersion;
import com.instaworkflow.resumeapi.repository.ResumeDataRepository;
import com.instaworkflow.resumeapi.repository.ResumeVersionRepository;
import com.instaworkflow.resumeapi.service.strategy.ResumeRendererStrategy;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class ResumeServiceTest {

    private final ObjectMapper mapper = new ObjectMapper();
    private ResumeRendererStrategy strategy;
    private ValidationService validator;
    private ResumeDataRepository resumeRepo;
    private ResumeVersionRepository versionRepo;
    private RenderCacheService cacheService;
    private ResumeService service;

    @BeforeEach
    void setUp() {
        strategy = mock(ResumeRendererStrategy.class);
        validator = mock(ValidationService.class);
        resumeRepo = mock(ResumeDataRepository.class);
        versionRepo = mock(ResumeVersionRepository.class);
        cacheService = new RenderCacheService(10);

        when(strategy.supports(EngineType.HTML)).thenReturn(true);
        service = new ResumeService(List.of(strategy), validator, resumeRepo, versionRepo, cacheService);
    }

    @Test
    void cachesGeneratedPdfAcrossIdenticalRequests() throws Exception {
        JsonNode data = mapper.readTree("{\"basics\":{\"name\":\"Ada\"}}");
        when(strategy.render("corporate", data, Map.of("primaryColor", "112233"))).thenReturn(new byte[]{1, 2, 3});

        byte[] first = service.generatePdfSync("corporate", data, EngineType.HTML, Map.of("primaryColor", "112233"));
        byte[] second = service.generatePdfSync("corporate", data, EngineType.HTML, Map.of("primaryColor", "112233"));

        assertArrayEquals(new byte[]{1, 2, 3}, first);
        assertArrayEquals(first, second);
        verify(strategy, times(1)).render(any(), any(), any());
    }

    @Test
    void updateSnapshotsPreviousVersionAndIncrementsVersionNumber() throws Exception {
        UUID id = UUID.randomUUID();
        JsonNode oldPayload = mapper.readTree("{\"basics\":{\"name\":\"Old\"}}");
        JsonNode newPayload = mapper.readTree("{\"basics\":{\"name\":\"New\"}}");

        ResumeData existing = new ResumeData();
        existing.setId(id);
        existing.setTenantId(1L);
        existing.setVersion(1);
        existing.setTitle("Old Resume");
        existing.setJsonPayload(oldPayload);

        when(resumeRepo.findByIdAndTenantId(id, 1L)).thenReturn(Optional.of(existing));

        service.updateResumeData(id, 1L, newPayload);

        ArgumentCaptor<ResumeVersion> snapshotCaptor = ArgumentCaptor.forClass(ResumeVersion.class);
        verify(versionRepo).save(snapshotCaptor.capture());
        assertEquals(1, snapshotCaptor.getValue().getVersionNumber());
        assertEquals("Old", snapshotCaptor.getValue().getJsonPayload().path("basics").path("name").asText());

        assertEquals(2, existing.getVersion());
        assertEquals("New", existing.getJsonPayload().path("basics").path("name").asText());
        verify(resumeRepo).save(existing);
    }

    @Test
    void throwsNotFoundOnMissingUpdateOrDelete() throws Exception {
        UUID missingId = UUID.randomUUID();
        JsonNode payload = mapper.readTree("{\"basics\":{\"name\":\"Ada\"}}");
        when(resumeRepo.findByIdAndTenantId(missingId, 1L)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () -> service.updateResumeData(missingId, 1L, payload));
        assertThrows(ResourceNotFoundException.class, () -> service.deleteResumeData(missingId, 1L));
    }

    @Test
    void rendersHtmlPreviewWithoutPdfCompilation() throws Exception {
        JsonNode payload = mapper.readTree("{\"basics\":{\"name\":\"Ada\"}}");
        when(strategy.renderHtml("corporate", payload, Map.of())).thenReturn("<html>Ada</html>");

        String html = service.renderHtmlPreview("corporate", payload, Map.of());
        assertEquals("<html>Ada</html>", html);
        verify(strategy, never()).render(any(), any(), any());
    }
}
