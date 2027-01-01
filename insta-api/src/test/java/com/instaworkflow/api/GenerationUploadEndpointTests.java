package com.instaworkflow.api;

import com.cloudinary.Cloudinary;
import com.cloudinary.Uploader;
import com.cloudinary.utils.ObjectUtils;
import com.instaworkflow.api.config.InstagramProperties;
import com.instaworkflow.api.controller.GenerationController;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.service.CodeValidationService;
import com.instaworkflow.api.service.GenerationService;
import com.instaworkflow.api.service.GitHubMetadataService;
import com.instaworkflow.api.service.JobEventService;
import com.instaworkflow.api.service.NotificationService;
import com.instaworkflow.api.service.PublisherScheduler;
import com.instaworkflow.api.service.RenderingService;
import com.instaworkflow.api.service.storage.CloudinaryStorageService;
import com.instaworkflow.api.service.storage.LocalStorageService;
import com.instaworkflow.api.service.storage.StorageService;
import jakarta.servlet.MultipartConfigElement;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.Base64;
import java.util.Properties;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@TestPropertySource(properties = {
        "spring.servlet.multipart.max-file-size=15MB",
        "spring.servlet.multipart.max-request-size=60MB"
})
class GenerationUploadEndpointTests {

    // Minimal valid 1x1 transparent PNG
    private static final byte[] VALID_PNG_BYTES = Base64.getDecoder().decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==");

    @Autowired
    private JobRepository jobRepository;

    @Autowired
    private MultipartConfigElement multipartConfigElement;

    private StorageService storageService;
    private JobEventService jobEventService;
    private InstagramProperties instagramProperties;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        storageService = mock(StorageService.class);
        jobEventService = mock(JobEventService.class);
        instagramProperties = new InstagramProperties();
        instagramProperties.setDryRun(true);

        GenerationService generationService = new GenerationService(
                mock(ChatModel.class),
                mock(RenderingService.class),
                storageService,
                jobRepository,
                mock(GitHubMetadataService.class),
                jobEventService,
                mock(CodeValidationService.class),
                mock(NotificationService.class),
                mock(PublisherScheduler.class));

        mockMvc = MockMvcBuilders.standaloneSetup(
                new GenerationController(generationService, jobEventService, instagramProperties)).build();
    }

    private MockMultipartFile validPng(int index) {
        return new MockMultipartFile(
                "files",
                "slide_" + index + ".png",
                MediaType.IMAGE_PNG_VALUE,
                VALID_PNG_BYTES);
    }

    @Test
    void req14_uploadsFivePngsToStorageAndPersistsCompletedJob() throws Exception {
        long countBefore = jobRepository.count();
        when(storageService.saveImage(any(byte[].class), anyString()))
                .thenAnswer(inv -> "https://res.cloudinary.com/demo/image/upload/" + inv.getArgument(1) + ".png");

        MockMultipartHttpServletRequestBuilder req = multipart("/api/v1/carousels/upload");
        for (int i = 1; i <= 5; i++) {
            req.file(validPng(i));
        }

        String body = mockMvc.perform(req
                        .param("topic", "spf13/cobra")
                        .param("pillar", "  Go CLI  ")
                        .param("tone", "  educational  ")
                        .param("caption", "  Build clean Go CLIs  ")
                        .param("hashtags", "#golang #cli, cobra"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.topic").value("spf13/cobra"))
                .andExpect(jsonPath("$.caption").value("Build clean Go CLIs"))
                .andExpect(jsonPath("$.hashtags").value("golang,cli,cobra"))
                .andExpect(jsonPath("$.tenantId").value(1))
                .andExpect(jsonPath("$.dryRun").value(true))
                .andExpect(jsonPath("$.imageUrls.length()").value(5))
                .andReturn()
                .getResponse()
                .getContentAsString();

        assertThat(jobRepository.count()).isEqualTo(countBefore + 1);
        verify(storageService, times(5)).saveImage(eq(VALID_PNG_BYTES), contains("_slide_"));

        String jobId = com.fasterxml.jackson.databind.json.JsonMapper.builder().build()
                .readTree(body).get("jobId").asText();
        Job saved = jobRepository.findById(UUID.fromString(jobId)).orElseThrow();
        assertThat(saved.getStatus()).isEqualTo(JobStatus.COMPLETED);
        assertThat(saved.getPillar()).isEqualTo("Go CLI");
        assertThat(saved.getTone()).isEqualTo("educational");
        assertThat(saved.getImageUrls()).hasSize(5);
        assertThat(saved.getImageUrls()).allMatch(url -> url.startsWith("https://res.cloudinary.com/demo/image/upload/"));
        assertThat(saved.getScheduledAt()).isNull();
        verify(jobEventService).publish(eq(saved.getId()), eq(JobStatus.COMPLETED), anyString());
    }

    @Test
    void req14_approveImmediatelyPersistsApprovedJobWithScheduledAt() throws Exception {
        when(storageService.saveImage(any(byte[].class), anyString()))
                .thenReturn("https://res.cloudinary.com/demo/image/upload/slide.png");

        mockMvc.perform(multipart("/api/v1/carousels/upload")
                        .file(validPng(1))
                        .param("topic", "gin-gonic/gin")
                        .param("scheduledAt", "2026-12-28T09:30:00+05:30")
                        .param("approveImmediately", "true"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("APPROVED"))
                .andExpect(jsonPath("$.topic").value("gin-gonic/gin"))
                .andExpect(jsonPath("$.scheduledAt").value("2026-12-28T04:00:00Z"));

        Job saved = jobRepository.findTop20ByOrderByCreatedAtDesc().stream()
                .filter(j -> "gin-gonic/gin".equals(j.getTopic()))
                .findFirst()
                .orElseThrow();
        assertThat(saved.getStatus()).isEqualTo(JobStatus.APPROVED);
        assertThat(saved.getScheduledAt()).isEqualTo(Instant.parse("2026-12-28T04:00:00Z"));
    }

    @Test
    void req22_rejectsZeroFilesWithoutPersistingJob() throws Exception {
        long countBefore = jobRepository.count();

        mockMvc.perform(multipart("/api/v1/carousels/upload")
                        .param("topic", "empty-upload"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("At least 1 PNG")));

        assertThat(jobRepository.count()).isEqualTo(countBefore);
        verifyNoInteractions(storageService);
    }

    @Test
    void req22_rejectsMoreThanTenFilesWithoutPersistingJob() throws Exception {
        long countBefore = jobRepository.count();

        MockMultipartHttpServletRequestBuilder req = multipart("/api/v1/carousels/upload");
        for (int i = 1; i <= 11; i++) {
            req.file(validPng(i));
        }

        mockMvc.perform(req.param("topic", "too-many-files"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("At most 10 PNG")));

        assertThat(jobRepository.count()).isEqualTo(countBefore);
        verifyNoInteractions(storageService);
    }

    @Test
    void req22_rejectsSpoofedPngContentTypeWithNonPngBytes() throws Exception {
        long countBefore = jobRepository.count();
        MockMultipartFile spoofed = new MockMultipartFile(
                "files",
                "fake.png",
                MediaType.IMAGE_PNG_VALUE,
                new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 0, 0, 0, 0, 0});

        mockMvc.perform(multipart("/api/v1/carousels/upload")
                        .file(validPng(1))
                        .file(spoofed)
                        .param("topic", "spoofed-jpeg"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("Slide 2")))
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("not a valid PNG")));

        assertThat(jobRepository.count()).isEqualTo(countBefore);
        verifyNoInteractions(storageService);
    }

    @Test
    void req22_rejectsWrongContentTypeEvenWithPngMagicBytes() throws Exception {
        long countBefore = jobRepository.count();
        MockMultipartFile wrongMime = new MockMultipartFile(
                "files",
                "slide.jpg",
                MediaType.IMAGE_JPEG_VALUE,
                VALID_PNG_BYTES);

        mockMvc.perform(multipart("/api/v1/carousels/upload")
                        .file(wrongMime)
                        .param("topic", "wrong-content-type"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("image/jpeg")));

        assertThat(jobRepository.count()).isEqualTo(countBefore);
        verifyNoInteractions(storageService);
    }

    @Test
    void req22_rejectsBlankTopicAndInvalidScheduledAt() throws Exception {
        long countBefore = jobRepository.count();

        mockMvc.perform(multipart("/api/v1/carousels/upload")
                        .file(validPng(1))
                        .param("topic", "   "))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("Topic is required")));

        mockMvc.perform(multipart("/api/v1/carousels/upload")
                        .file(validPng(1))
                        .param("topic", "valid-topic")
                        .param("scheduledAt", "not-a-timestamp"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("scheduledAt")));

        mockMvc.perform(multipart("/api/v1/carousels/upload")
                        .file(validPng(1))
                        .param("topic", "naive-topic")
                        .param("scheduledAt", "2026-12-28T09:30:00"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("with timezone offset")));

        assertThat(jobRepository.count()).isEqualTo(countBefore);
        verifyNoInteractions(storageService);
    }

    @Test
    void req14_storageFailureAbortsWithoutPersistingPartialJob() throws Exception {
        long countBefore = jobRepository.count();
        when(storageService.saveImage(any(byte[].class), contains("_slide_1")))
                .thenReturn("https://res.cloudinary.com/demo/image/upload/slide1.png");
        when(storageService.saveImage(any(byte[].class), contains("_slide_2")))
                .thenThrow(new RuntimeException("Cloudinary 503"));

        mockMvc.perform(multipart("/api/v1/carousels/upload")
                        .file(validPng(1))
                        .file(validPng(2))
                        .file(validPng(3))
                        .param("topic", "partial-fail"))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("Failed to upload slide 2")));

        assertThat(jobRepository.count()).isEqualTo(countBefore);
        verify(storageService).deleteImage(contains("_slide_1"));
        verify(storageService, never()).deleteImage(contains("_slide_2"));
        verify(storageService, never()).deleteImage(contains("_slide_3"));
        verify(storageService, never()).saveImage(any(byte[].class), contains("_slide_3"));
        verifyNoInteractions(jobEventService);
    }

    @Test
    void req14_cleanupFailureDoesNotMaskPrimaryUploadError() throws Exception {
        long countBefore = jobRepository.count();
        when(storageService.saveImage(any(byte[].class), contains("_slide_1")))
                .thenReturn("https://res.cloudinary.com/demo/image/upload/slide1.png");
        when(storageService.saveImage(any(byte[].class), contains("_slide_2")))
                .thenThrow(new RuntimeException("Cloudinary 503"));
        doThrow(new RuntimeException("Destroy timeout"))
                .when(storageService).deleteImage(contains("_slide_1"));

        mockMvc.perform(multipart("/api/v1/carousels/upload")
                        .file(validPng(1))
                        .file(validPng(2))
                        .param("topic", "cleanup-fail"))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("Failed to upload slide 2: Cloudinary 503")));

        assertThat(jobRepository.count()).isEqualTo(countBefore);
        verify(storageService).deleteImage(contains("_slide_1"));
        verifyNoInteractions(jobEventService);
    }

    @Test
    void req14_storageDeleteHooksRemoveLocalAndCloudinaryAssets() throws Exception {
        LocalStorageService localStorage = new LocalStorageService();
        String key = "cleanup_test_" + UUID.randomUUID().toString().substring(0, 8);
        String savedPath = localStorage.saveImage(VALID_PNG_BYTES, key);
        try {
            assertThat(Files.exists(Path.of(savedPath))).isTrue();
            localStorage.deleteImage(key);
            assertThat(Files.exists(Path.of(savedPath))).isFalse();
        } finally {
            Files.deleteIfExists(Path.of(savedPath));
        }

        Cloudinary cloudinary = mock(Cloudinary.class);
        Uploader uploader = mock(Uploader.class);
        when(cloudinary.uploader()).thenReturn(uploader);
        CloudinaryStorageService cloudinaryStorage = new CloudinaryStorageService(cloudinary);
        cloudinaryStorage.deleteImage("studio_demo_slide_1");
        verify(uploader).destroy("studio_demo_slide_1", ObjectUtils.emptyMap());
    }

    @Test
    void req14_jobSaveFailureCleansUpUploadedSlides() throws Exception {
        JobRepository failingRepo = mock(JobRepository.class);
        when(failingRepo.save(any(Job.class))).thenThrow(new RuntimeException("DB unavailable"));
        StorageService cleanupStorage = mock(StorageService.class);
        when(cleanupStorage.saveImage(any(byte[].class), anyString()))
                .thenAnswer(inv -> "https://res.cloudinary.com/demo/image/upload/" + inv.getArgument(1) + ".png");

        GenerationService failingService = new GenerationService(
                mock(ChatModel.class),
                mock(RenderingService.class),
                cleanupStorage,
                failingRepo,
                mock(GitHubMetadataService.class),
                mock(JobEventService.class),
                mock(CodeValidationService.class),
                mock(NotificationService.class),
                mock(PublisherScheduler.class));

        MockMultipartFile png1 = validPng(1);
        MockMultipartFile png2 = validPng(2);
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> failingService.createUploadedJob(
                        java.util.List.of(png1, png2), "db-fail", null, null, null, false, 1L))
                .isInstanceOf(RuntimeException.class)
                .hasMessageContaining("DB unavailable");

        verify(cleanupStorage).deleteImage(contains("_slide_1"));
        verify(cleanupStorage).deleteImage(contains("_slide_2"));
    }

    @Test
    void req14_springMultipartConfigBindsConfiguredUploadLimits() throws Exception {
        assertThat(multipartConfigElement.getMaxFileSize()).isEqualTo(15L * 1024 * 1024);
        assertThat(multipartConfigElement.getMaxRequestSize()).isEqualTo(60L * 1024 * 1024);

        Properties mainProps = new Properties();
        try (InputStream in = Files.newInputStream(Path.of("src/main/resources/application.properties"))) {
            mainProps.load(in);
        }
        assertThat(mainProps.getProperty("spring.servlet.multipart.max-file-size"))
                .isEqualTo("${MAX_VIDEO_UPLOAD_SIZE:50MB}");
        assertThat(mainProps.getProperty("app.upload.max-image-size"))
                .isEqualTo("${MAX_UPLOAD_FILE_SIZE:15MB}");
        assertThat(mainProps.getProperty("app.upload.max-video-size"))
                .isEqualTo("${MAX_VIDEO_UPLOAD_SIZE:50MB}");
        assertThat(mainProps.getProperty("spring.servlet.multipart.max-request-size"))
                .isEqualTo("${MAX_UPLOAD_REQUEST_SIZE:60MB}");
    }
}
