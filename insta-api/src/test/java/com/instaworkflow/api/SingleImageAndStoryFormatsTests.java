package com.instaworkflow.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.config.InstagramProperties;
import com.instaworkflow.api.controller.GenerationController;
import com.instaworkflow.api.controller.GenerationControllerAdvice;
import com.instaworkflow.api.dto.CarouselData;
import com.instaworkflow.api.dto.GenerationRequest;
import com.instaworkflow.api.dto.MediaFormat;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.repository.BrandKitRepository;
import com.instaworkflow.api.repository.InstagramAccountRepository;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.service.CodeValidationService;
import com.instaworkflow.api.service.GenerationService;
import com.instaworkflow.api.service.GitHubMetadataService;
import com.instaworkflow.api.service.JobEventService;
import com.instaworkflow.api.service.NotificationService;
import com.instaworkflow.api.service.PublisherScheduler;
import com.instaworkflow.api.service.RenderingService;
import com.instaworkflow.api.service.storage.LocalStorageService;
import com.instaworkflow.api.service.storage.StorageService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.thymeleaf.TemplateEngine;

import com.sun.net.httpserver.HttpServer;
import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.concurrent.atomic.AtomicReference;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class SingleImageAndStoryFormatsTests {

    private static final byte[] VALID_PNG_BYTES = Base64.getDecoder().decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==");

    private static final byte[] VALID_JPEG_BYTES = createValidJpegBytes(4, 4);

    @Autowired
    private WebApplicationContext wac;

    @Autowired
    private JobRepository jobRepository;

    @Autowired
    private BrandKitRepository brandKitRepository;

    @Autowired
    private InstagramAccountRepository accountRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        jobRepository.deleteAll();
        mockMvc = MockMvcBuilders.webAppContextSetup(wac).build();
    }

    private static byte[] createValidJpegBytes(int width, int height) {
        try {
            BufferedImage img = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            ImageIO.write(img, "jpg", out);
            return out.toByteArray();
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }

    @Test
    void req01_flywayV3AddsSourceJobIdAndAspectRatioWithNullableDefaultsAndOnDeleteSetNull() {
        Integer sourceJobIdColCount = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
                WHERE TABLE_NAME = 'JOBS' AND COLUMN_NAME = 'SOURCE_JOB_ID'
                """, Integer.class);
        Integer aspectRatioColCount = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
                WHERE TABLE_NAME = 'JOBS' AND COLUMN_NAME = 'ASPECT_RATIO'
                """, Integer.class);
        assertThat(sourceJobIdColCount).isEqualTo(1);
        assertThat(aspectRatioColCount).isEqualTo(1);

        Job source = new Job("source-carousel", JobStatus.COMPLETED);
        source.setTenantId(1L);
        source = jobRepository.saveAndFlush(source);
        assertThat(source.getSourceJobId()).isNull();
        assertThat(source.getAspectRatio()).isNull();

        Job derived = new Job("derived-story", JobStatus.COMPLETED);
        derived.setTenantId(1L);
        derived.setMediaFormat("STORY");
        derived.setAspectRatio("9:16");
        derived.setSourceJobId(source.getId());
        derived = jobRepository.saveAndFlush(derived);

        Job reloaded = jobRepository.findById(derived.getId()).orElseThrow();
        assertThat(reloaded.getTenantId()).isEqualTo(1L);
        assertThat(reloaded.getSourceJobId()).isEqualTo(source.getId());
        assertThat(reloaded.getAspectRatio()).isEqualTo("9:16");

        jobRepository.deleteById(source.getId());
        jobRepository.flush();

        UUID afterDeleteSourceJobId = jdbcTemplate.queryForObject(
                "SELECT source_job_id FROM jobs WHERE id = ?",
                UUID.class,
                derived.getId());
        assertThat(afterDeleteSourceJobId).isNull();
    }

    @Test
    void req02_mediaFormatAndAspectRatioDefaultsAndResponseFields() throws Exception {
        // Omitted mediaFormat defaults to CAROUSEL with null aspectRatio and null sourceJobId
        String legacyJson = mockMvc.perform(post("/api/v1/carousels")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "topic": "Go slices",
                                  "pillar": "Go Bites",
                                  "tone": "educational"
                                }
                                """))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.mediaFormat").value("CAROUSEL"))
                .andExpect(jsonPath("$.aspectRatio").value(nullValue()))
                .andExpect(jsonPath("$.sourceJobId").value(nullValue()))
                .andExpect(jsonPath("$.tenantId").value(1))
                .andReturn().getResponse().getContentAsString();
        String legacyId = objectMapper.readTree(legacyJson).get("jobId").asText();

        // SINGLE_IMAGE without aspectRatio defaults to 4:5
        mockMvc.perform(post("/api/v1/carousels")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "topic": "Go maps",
                                  "pillar": "Go Bites",
                                  "tone": "educational",
                                  "mediaFormat": "SINGLE_IMAGE"
                                }
                                """))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.mediaFormat").value("SINGLE_IMAGE"))
                .andExpect(jsonPath("$.aspectRatio").value("4:5"))
                .andExpect(jsonPath("$.sourceJobId").value(nullValue()));

        // SINGLE_IMAGE with explicit 1:1
        mockMvc.perform(post("/api/v1/carousels")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "topic": "Go square",
                                  "pillar": "Go Bites",
                                  "tone": "educational",
                                  "mediaFormat": "single_image",
                                  "aspectRatio": "1:1"
                                }
                                """))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.mediaFormat").value("SINGLE_IMAGE"))
                .andExpect(jsonPath("$.aspectRatio").value("1:1"));

        // STORY without aspectRatio defaults to 9:16
        mockMvc.perform(post("/api/v1/carousels")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "topic": "Go story",
                                  "pillar": "Go Bites",
                                  "tone": "educational",
                                  "mediaFormat": "STORY"
                                }
                                """))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.mediaFormat").value("STORY"))
                .andExpect(jsonPath("$.aspectRatio").value("9:16"));

        // GET detail exposes sourceJobId and aspectRatio
        JsonNode detail = objectMapper.readTree(
                mockMvc.perform(get("/api/v1/carousels/{id}", legacyId))
                        .andExpect(status().isOk())
                        .andReturn().getResponse().getContentAsString());
        assertThat(detail.has("sourceJobId")).isTrue();
        assertThat(detail.has("aspectRatio")).isTrue();
    }

    @ParameterizedTest
    @CsvSource({
            "STORY, 1:1",
            "STORY, 4:5",
            "SINGLE_IMAGE, 9:16",
            "SINGLE_IMAGE, 16:9",
            "CAROUSEL, 4:5",
            "CAROUSEL, 9:16",
            "REEL, 1:1",
            "REEL, 4:5",
            "UNKNOWN, 4:5"
    })
    void req02_rejectsInvalidFormatOrAspectRatioCombinationsWithoutCreatingJob(
            String mediaFormat, String aspectRatio) throws Exception {
        long before = jobRepository.count();

        mockMvc.perform(post("/api/v1/carousels")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "topic": "Invalid combo",
                                  "pillar": "Go Bites",
                                  "tone": "educational",
                                  "mediaFormat": "%s",
                                  "aspectRatio": "%s"
                                }
                                """.formatted(mediaFormat, aspectRatio)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").isNotEmpty());

        assertThat(jobRepository.count()).isEqualTo(before);
    }

    @Test
    void req04_uploadAcceptsSingleJpegForSingleImageAndStoryAndRejectsInvalidUploads() throws Exception {
        StorageService storageService = mock(StorageService.class);
        when(storageService.saveImage(any(byte[].class), anyString()))
                .thenAnswer(inv -> "https://res.cloudinary.com/demo/" + inv.getArgument(1) + ".jpg");

        InstagramProperties props = new InstagramProperties();
        props.setDryRun(true);
        GenerationService genService = new GenerationService(
                mock(ChatModel.class),
                mock(RenderingService.class),
                storageService,
                jobRepository,
                mock(GitHubMetadataService.class),
                mock(JobEventService.class),
                mock(CodeValidationService.class),
                mock(NotificationService.class),
                mock(PublisherScheduler.class),
                brandKitRepository,
                accountRepository);
        MockMvc uploadMvc = MockMvcBuilders.standaloneSetup(
                        new GenerationController(genService, mock(JobEventService.class), props))
                .setControllerAdvice(new GenerationControllerAdvice())
                .build();

        MockMultipartFile jpeg1 = new MockMultipartFile("files", "frame1.jpg", MediaType.IMAGE_JPEG_VALUE, VALID_JPEG_BYTES);
        MockMultipartFile jpeg2 = new MockMultipartFile("files", "frame2.jpg", MediaType.IMAGE_JPEG_VALUE, VALID_JPEG_BYTES);
        MockMultipartFile png = new MockMultipartFile("files", "frame.png", MediaType.IMAGE_PNG_VALUE, VALID_PNG_BYTES);
        MockMultipartFile spoofedJpeg = new MockMultipartFile("files", "fake.jpg", MediaType.IMAGE_JPEG_VALUE, VALID_PNG_BYTES);

        // 2 files for SINGLE_IMAGE -> 400 before storage
        uploadMvc.perform(multipart("/api/v1/carousels/upload")
                        .file(jpeg1)
                        .file(jpeg2)
                        .param("topic", "two-files-single")
                        .param("mediaFormat", "SINGLE_IMAGE"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("Exactly 1 JPEG")));

        // 2 files for STORY -> 400 before storage
        uploadMvc.perform(multipart("/api/v1/carousels/upload")
                        .file(jpeg1)
                        .file(jpeg2)
                        .param("topic", "two-files-story")
                        .param("mediaFormat", "STORY"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("Exactly 1 JPEG")));

        // 0 files for STORY -> 400 before storage
        uploadMvc.perform(multipart("/api/v1/carousels/upload")
                        .param("topic", "zero-files-story")
                        .param("mediaFormat", "STORY"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("Exactly 1 JPEG")));

        // PNG mime for SINGLE_IMAGE -> 400 before storage
        uploadMvc.perform(multipart("/api/v1/carousels/upload")
                        .file(png)
                        .param("topic", "png-for-single")
                        .param("mediaFormat", "SINGLE_IMAGE"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("JPEG")));

        // Spoofed JPEG mime with PNG magic bytes -> 400 before storage
        uploadMvc.perform(multipart("/api/v1/carousels/upload")
                        .file(spoofedJpeg)
                        .param("topic", "spoofed-jpeg")
                        .param("mediaFormat", "STORY"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("not a valid JPEG")));

        // Invalid aspect ratio combo -> 400 before storage
        uploadMvc.perform(multipart("/api/v1/carousels/upload")
                        .file(jpeg1)
                        .param("topic", "bad-aspect-story")
                        .param("mediaFormat", "STORY")
                        .param("aspectRatio", "1:1"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("9:16")));

        // Truncated 2-byte JPEG signature (missing 3rd 0xFF byte) -> 400 before storage
        MockMultipartFile truncatedJpeg = new MockMultipartFile(
                "files", "trunc.jpg", MediaType.IMAGE_JPEG_VALUE, new byte[]{(byte) 0xFF, (byte) 0xD8});
        uploadMvc.perform(multipart("/api/v1/carousels/upload")
                        .file(truncatedJpeg)
                        .param("topic", "truncated-jpeg")
                        .param("mediaFormat", "SINGLE_IMAGE"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("not a valid JPEG")));

        // JPEG > 8 MB -> 400 before storage
        byte[] oversized = new byte[GenerationService.MAX_STATIC_JPEG_BYTES + 1];
        oversized[0] = (byte) 0xFF;
        oversized[1] = (byte) 0xD8;
        oversized[2] = (byte) 0xFF;
        MockMultipartFile bigJpeg = new MockMultipartFile("files", "big.jpg", MediaType.IMAGE_JPEG_VALUE, oversized);
        uploadMvc.perform(multipart("/api/v1/carousels/upload")
                        .file(bigJpeg)
                        .param("topic", "oversized-jpeg")
                        .param("mediaFormat", "SINGLE_IMAGE"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("8 MB")));

        verifyNoInteractions(storageService);

        // Valid SINGLE_IMAGE upload -> 201 Created, default 4:5
        uploadMvc.perform(multipart("/api/v1/carousels/upload")
                        .file(jpeg1)
                        .param("topic", "valid-single-jpeg")
                        .param("mediaFormat", "SINGLE_IMAGE"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.mediaFormat").value("SINGLE_IMAGE"))
                .andExpect(jsonPath("$.aspectRatio").value("4:5"))
                .andExpect(jsonPath("$.tenantId").value(1))
                .andExpect(jsonPath("$.imageUrls.length()").value(1));

        // Valid STORY upload -> 201 Created, default 9:16
        uploadMvc.perform(multipart("/api/v1/carousels/upload")
                        .file(jpeg1)
                        .param("topic", "valid-story-jpeg")
                        .param("mediaFormat", "STORY"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.mediaFormat").value("STORY"))
                .andExpect(jsonPath("$.aspectRatio").value("9:16"))
                .andExpect(jsonPath("$.imageUrls.length()").value(1));

        // Legacy CAROUSEL still accepts PNGs unchanged
        MockMultipartFile png2 = new MockMultipartFile("files", "slide2.png", MediaType.IMAGE_PNG_VALUE, VALID_PNG_BYTES);
        uploadMvc.perform(multipart("/api/v1/carousels/upload")
                        .file(png)
                        .file(png2)
                        .param("topic", "legacy-carousel-upload"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.mediaFormat").value("CAROUSEL"))
                .andExpect(jsonPath("$.aspectRatio").value(nullValue()))
                .andExpect(jsonPath("$.imageUrls.length()").value(2));
    }

    @Test
    void req04_executeJobPipelineRoutesStaticFormatsToSingleFrameRendererAndCarouselToLegacyRenderer() {
        ChatModel chatModel = mock(ChatModel.class);
        String legacyJson = """
                {
                  "topic": "spf13/cobra",
                  "caption": "CLI power",
                  "hashtags": ["go", "cli"],
                  "slide1": {"owner": "spf13", "repo": "cobra", "stars": "39k", "bigTitle": "Cobra", "highlightedText": "Go", "description": "CLI lib"},
                  "slide2": {"headline": "Why"},
                  "slide3": {"headline": "Code", "beforeCode": "a()", "afterCode": "b()"},
                  "slide4": {"headline": "Deep"},
                  "slide5": {"headline": "Start", "quickstart": "go get x", "minimalSetup": "package main"}
                }
                """;
        when(chatModel.call(any(Prompt.class)))
                .thenReturn(new ChatResponse(List.of(new Generation(new AssistantMessage(legacyJson)))));

        RenderingService renderingService = mock(RenderingService.class);
        when(renderingService.renderSingleFrameWithArtifacts(any(), any(), any(), any(), any(), any()))
                .thenReturn(new RenderingService.RenderArtifacts(List.of("https://cdn.example/story.jpg"), null, 100, "ok"));
        when(renderingService.renderCarouselWithArtifacts(any(), any(), any(), any(), eq(false)))
                .thenReturn(new RenderingService.RenderArtifacts(List.of("https://cdn.example/s1.png"), null, 95, "ok"));

        JobRepository repo = mock(JobRepository.class);
        List<Job> store = new ArrayList<>();
        when(repo.save(any(Job.class))).thenAnswer(inv -> {
            Job j = inv.getArgument(0);
            if (j.getId() == null) {
                j.setId(UUID.randomUUID());
            }
            store.removeIf(existing -> existing.getId().equals(j.getId()));
            store.add(j);
            return j;
        });
        when(repo.findById(any(UUID.class))).thenAnswer(inv -> {
            UUID id = inv.getArgument(0);
            return store.stream().filter(j -> j.getId().equals(id)).findFirst();
        });
        when(repo.existsById(any(UUID.class))).thenAnswer(inv -> {
            UUID id = inv.getArgument(0);
            return store.stream().anyMatch(j -> j.getId().equals(id));
        });
        when(repo.updateStatusIfPresent(any(UUID.class), any(JobStatus.class))).thenAnswer(inv -> {
            UUID id = inv.getArgument(0);
            JobStatus status = inv.getArgument(1);
            return store.stream().filter(j -> j.getId().equals(id)).findFirst().map(j -> {
                j.setStatus(status);
                return 1;
            }).orElse(0);
        });

        GitHubMetadataService gh = mock(GitHubMetadataService.class);
        when(gh.fetchRepoStats(anyString())).thenReturn(Optional.empty());
        CodeValidationService validator = new CodeValidationService();
        GenerationService service = new GenerationService(
                chatModel, renderingService, mock(StorageService.class), repo, gh,
                mock(JobEventService.class), validator, mock(NotificationService.class),
                mock(PublisherScheduler.class), brandKitRepository, accountRepository);
        ReflectionTestUtils.setField(service, "promptResource",
                new ClassPathResource("prompts/carousel-generation-prompt.st"));

        Job storyJob = service.processGeneration(GenerationRequest.builder()
                .topic("spf13/cobra")
                .pillar("Go Bites")
                .tone("educational")
                .mediaFormat("STORY")
                .build(), 1L);
        assertThat(storyJob.getStatus()).isEqualTo(JobStatus.COMPLETED);
        assertThat(storyJob.getAspectRatio()).isEqualTo("9:16");
        verify(renderingService).renderSingleFrameWithArtifacts(
                any(CarouselData.class), any(), eq("Go Bites"), eq("educational"),
                eq(MediaFormat.STORY), eq("9:16"));

        Job singleJob = service.processGeneration(GenerationRequest.builder()
                .topic("spf13/cobra")
                .pillar("Go Bites")
                .tone("educational")
                .mediaFormat("SINGLE_IMAGE")
                .aspectRatio("1:1")
                .build(), 1L);
        assertThat(singleJob.getStatus()).isEqualTo(JobStatus.COMPLETED);
        assertThat(singleJob.getAspectRatio()).isEqualTo("1:1");
        verify(renderingService).renderSingleFrameWithArtifacts(
                any(CarouselData.class), any(), eq("Go Bites"), eq("educational"),
                eq(MediaFormat.SINGLE_IMAGE), eq("1:1"));

        Job carouselJob = service.processGeneration(GenerationRequest.builder()
                .topic("spf13/cobra")
                .pillar("Go Bites")
                .tone("educational")
                .build(), 1L);
        assertThat(carouselJob.getStatus()).isEqualTo(JobStatus.COMPLETED);
        assertThat(carouselJob.getMediaFormat()).isEqualTo("CAROUSEL");
        verify(renderingService).renderCarouselWithArtifacts(
                any(CarouselData.class), any(), eq("Go Bites"), eq("educational"), eq(false));
    }

    @Test
    void req04_captureJpegStepsQualityDownAndFailsExplicitlyWhenStillOver8Mb() throws Exception {
        // Steps down from 90 -> 80 -> 70
        List<Integer> triedQualities = new ArrayList<>();
        byte[] result = RenderingService.captureJpegWithinLimit(q -> {
            triedQualities.add(q);
            if (q > 70) {
                return new byte[RenderingService.MAX_JPEG_BYTES + 1024];
            }
            return VALID_JPEG_BYTES;
        }, MediaFormat.STORY);

        assertThat(result).isSameAs(VALID_JPEG_BYTES);
        assertThat(triedQualities).containsExactly(90, 80, 70);

        // Fails loudly if still > 8 MB at minimum quality (30)
        List<Integer> exhaustedQualities = new ArrayList<>();
        assertThatThrownBy(() -> RenderingService.captureJpegWithinLimit(q -> {
            exhaustedQualities.add(q);
            return new byte[RenderingService.MAX_JPEG_BYTES + 1];
        }, MediaFormat.SINGLE_IMAGE))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("SINGLE_IMAGE")
                .hasMessageContaining("8 MB")
                .hasMessageContaining("30");
        assertThat(exhaustedQualities).containsExactly(90, 80, 70, 60, 50, 40, 30);

        // Fails explicitly instead of returning an empty 0-byte JPEG buffer
        assertThatThrownBy(() -> RenderingService.captureJpegWithinLimit(q -> new byte[0], MediaFormat.STORY))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("STORY")
                .hasMessageContaining("empty");

        // RenderingService rejects unconfigured sidecar for single-frame JPEG
        RenderingService unconfigured = new RenderingService(
                mock(TemplateEngine.class), mock(StorageService.class));
        assertThatThrownBy(() -> unconfigured.renderSingleFrameWithArtifacts(
                CarouselData.builder().topic("demo").build(), "v1", "Go Bites", "educational",
                MediaFormat.STORY, null))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("SSR renderer is unreachable");

        // LocalStorageService saves JPEG with .jpg and PNG with .png, and deleteImage cleans both
        LocalStorageService local = new LocalStorageService();
        String jpgKey = "story_test_" + UUID.randomUUID().toString().substring(0, 8);
        String pngKey = "carousel_test_" + UUID.randomUUID().toString().substring(0, 8);
        String jpgPath = local.saveImage(VALID_JPEG_BYTES, jpgKey);
        String pngPath = local.saveImage(VALID_PNG_BYTES, pngKey);
        try {
            assertThat(jpgPath).endsWith(".jpg");
            assertThat(pngPath).endsWith(".png");
            assertThat(Files.exists(Path.of(jpgPath))).isTrue();
            assertThat(Files.exists(Path.of(pngPath))).isTrue();
            local.deleteImage(jpgKey);
            local.deleteImage(pngKey);
            assertThat(Files.exists(Path.of(jpgPath))).isFalse();
            assertThat(Files.exists(Path.of(pngPath))).isFalse();
        } finally {
            Files.deleteIfExists(Path.of(jpgPath));
            Files.deleteIfExists(Path.of(pngPath));
        }
    }

    @Test
    @Tag("browser")
    void req04_playwrightRendersExactDimensionsJpegForSingleAndStoryAndPngForCarousel() throws Exception {
        AtomicReference<String> lastRequestBody = new AtomicReference<>();
        HttpServer stubRenderer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        stubRenderer.createContext("/render", exchange -> {
            String reqBody = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            lastRequestBody.set(reqBody);
            JsonNode reqJson = objectMapper.readTree(reqBody);
            String format = reqJson.path("format").asText("carousel");
            String ratio = reqJson.path("aspectRatio").asText("1:1");
            int[] dims = MediaFormat.dimensionsForAspectRatio(ratio);
            String html = """
                    <!DOCTYPE html><html><body style="margin:0;padding:0;background:#0B0F19;">
                    <div id="slide-1" style="width:%dpx;height:%dpx;background:#0B0F19;color:#F8FAFC;font-family:sans-serif;display:flex;align-items:center;justify-content:center;">
                    <h1>%s %s</h1></div></body></html>
                    """.formatted(dims[0], dims[1], format, ratio);
            String json = objectMapper.writeValueAsString(java.util.Map.of(
                    "html", html,
                    "slideCount", 1,
                    "slideIds", List.of("slide-1")));
            byte[] respBytes = json.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, respBytes.length);
            exchange.getResponseBody().write(respBytes);
            exchange.close();
        });
        stubRenderer.start();

        String baseUrl = "http://127.0.0.1:" + stubRenderer.getAddress().getPort();
        LocalStorageService local = new LocalStorageService();
        RenderingService renderingService = new RenderingService(
                mock(TemplateEngine.class), local, null, baseUrl, 8081, false);
        CarouselData deck = CarouselData.builder()
                .topic("pw-verify")
                .slide1(CarouselData.Slide1.builder().bigTitle("Hello").build())
                .build();

        List<Path> createdFiles = new ArrayList<>();
        try {
            // STORY 9:16 -> JPEG 1080x1920 <= 8 MB
            RenderingService.RenderArtifacts storyArtifacts = renderingService.renderSingleFrameWithArtifacts(
                    deck, "v1", "Go Bites", "educational", MediaFormat.STORY, null);
            assertThat(storyArtifacts.imageUrls()).hasSize(1);
            Path storyPath = Path.of(storyArtifacts.imageUrls().get(0));
            createdFiles.add(storyPath);
            assertThat(storyPath.toString()).endsWith(".jpg");
            byte[] storyBytes = Files.readAllBytes(storyPath);
            assertThat(storyBytes.length).isLessThanOrEqualTo(RenderingService.MAX_JPEG_BYTES);
            assertThat(storyBytes[0] & 0xFF).isEqualTo(0xFF);
            assertThat(storyBytes[1] & 0xFF).isEqualTo(0xD8);
            assertThat(storyBytes[2] & 0xFF).isEqualTo(0xFF);
            BufferedImage storyImg = ImageIO.read(new ByteArrayInputStream(storyBytes));
            assertThat(storyImg.getWidth()).isEqualTo(1080);
            assertThat(storyImg.getHeight()).isEqualTo(1920);
            JsonNode storyReq = objectMapper.readTree(lastRequestBody.get());
            assertThat(storyReq.path("format").asText()).isEqualTo("story");
            assertThat(storyReq.path("aspectRatio").asText()).isEqualTo("9:16");

            // SINGLE_IMAGE 4:5 -> JPEG 1080x1350 <= 8 MB
            RenderingService.RenderArtifacts singleArtifacts = renderingService.renderSingleFrameWithArtifacts(
                    deck, "v1", "Go Bites", "educational", MediaFormat.SINGLE_IMAGE, "4:5");
            Path singlePath = Path.of(singleArtifacts.imageUrls().get(0));
            createdFiles.add(singlePath);
            assertThat(singlePath.toString()).endsWith(".jpg");
            byte[] singleBytes = Files.readAllBytes(singlePath);
            assertThat(singleBytes[0] & 0xFF).isEqualTo(0xFF);
            assertThat(singleBytes[1] & 0xFF).isEqualTo(0xD8);
            assertThat(singleBytes[2] & 0xFF).isEqualTo(0xFF);
            BufferedImage singleImg = ImageIO.read(new ByteArrayInputStream(singleBytes));
            assertThat(singleImg.getWidth()).isEqualTo(1080);
            assertThat(singleImg.getHeight()).isEqualTo(1350);
            JsonNode singleReq = objectMapper.readTree(lastRequestBody.get());
            assertThat(singleReq.path("format").asText()).isEqualTo("single");
            assertThat(singleReq.path("aspectRatio").asText()).isEqualTo("4:5");

            // CAROUSEL -> PNG 1080x1080 unchanged
            RenderingService.RenderArtifacts carouselArtifacts = renderingService.renderCarouselWithArtifacts(
                    deck, "v1", "Go Bites", "educational", false);
            Path carouselPath = Path.of(carouselArtifacts.imageUrls().get(0));
            createdFiles.add(carouselPath);
            assertThat(carouselPath.toString()).endsWith(".png");
            byte[] pngBytes = Files.readAllBytes(carouselPath);
            assertThat(pngBytes[0] & 0xFF).isEqualTo(0x89);
            assertThat(pngBytes[1] & 0xFF).isEqualTo(0x50);
            assertThat(pngBytes[2] & 0xFF).isEqualTo(0x4E);
            assertThat(pngBytes[3] & 0xFF).isEqualTo(0x47);
            BufferedImage pngImg = ImageIO.read(new ByteArrayInputStream(pngBytes));
            assertThat(pngImg.getWidth()).isEqualTo(1080);
            assertThat(pngImg.getHeight()).isEqualTo(1080);
        } finally {
            renderingService.shutdownBrowser();
            stubRenderer.stop(0);
            for (Path p : createdFiles) {
                Files.deleteIfExists(p);
            }
        }
    }
}
