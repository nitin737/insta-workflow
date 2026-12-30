package com.instaworkflow.api;

import com.cloudinary.Cloudinary;
import com.cloudinary.Uploader;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.config.InstagramProperties;
import com.instaworkflow.api.controller.GenerationController;
import com.instaworkflow.api.controller.GenerationControllerAdvice;
import com.instaworkflow.api.controller.ReelsController;
import com.instaworkflow.api.dto.AudioTrack;
import com.instaworkflow.api.dto.MediaFormat;
import com.instaworkflow.api.dto.ReelSpecSnapshot;
import com.instaworkflow.api.dto.ReelStoryboard;
import com.instaworkflow.api.dto.VideoProbe;
import com.instaworkflow.api.entity.BrandKitEntity;
import com.instaworkflow.api.entity.InstagramAccount;
import com.instaworkflow.api.entity.InstagramAccountStoredStatus;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.repository.BrandKitRepository;
import com.instaworkflow.api.repository.InstagramAccountRepository;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.service.AccountCredentialException;
import com.instaworkflow.api.service.CodeValidationService;
import com.instaworkflow.api.service.GenerationService;
import com.instaworkflow.api.service.GitHubMetadataService;
import com.instaworkflow.api.service.InstagramCredentialResolver;
import com.instaworkflow.api.service.InstagramPublisherService;
import com.instaworkflow.api.service.InstagramTokenCryptoService;
import com.instaworkflow.api.service.JobEventService;
import com.instaworkflow.api.service.NotificationService;
import com.instaworkflow.api.service.PublisherScheduler;
import com.instaworkflow.api.service.ReelRenderingService;
import com.instaworkflow.api.service.ReelStoryboardService;
import com.instaworkflow.api.service.RenderingService;
import com.instaworkflow.api.service.VideoRendererClient;
import com.instaworkflow.api.service.VideoRendererUnavailableException;
import com.instaworkflow.api.service.storage.CloudinaryStorageService;
import com.instaworkflow.api.service.storage.LocalStorageService;
import com.instaworkflow.api.service.storage.StorageService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.util.unit.DataSize;
import org.springframework.web.client.RestClient;

import java.io.File;
import java.lang.reflect.Constructor;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class ReelsApiStorageAndPublishTests {

    private static final byte[] VALID_JPEG_BYTES = new byte[]{
            (byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0x00, 0x10, 'J', 'F', 'I', 'F', 0x00, 0x01
    };

    private static final String LEGACY_FIVE_SLIDE_JSON = """
            {
              "topic": "spf13/cobra",
              "caption": "Build CLI tools in Go",
              "hashtags": ["golang", "cli", "devtools", "backend", "opensource"],
              "slide1": {
                "owner": "spf13", "repo": "cobra", "stars": "39k",
                "bigTitle": "Cobra CLI Framework for Go", "highlightedText": "Go",
                "description": "CLI toolkit", "about": "Powers kubectl and hugo",
                "tags": ["go"], "license": "Apache-2.0", "activity": "Active",
                "watchers": 500, "forks": 2900, "latestRelease": "v1.8.0",
                "contributorsCount": 280, "langGoPct": 98.0, "langOtherPct": 2.0,
                "backgroundImage": "/slide1-bg.jpg"
              },
              "slide2": {
                "headline": "Why raw flags hurt",
                "pain": "Nested subcommands get messy", "cure": "Use Cobra commands",
                "features": ["Subcommands", "Flags", "Help gen"],
                "backgroundImage": "/background.png"
              },
              "slide3": {
                "headline": "Before vs After",
                "beforeCode": "```go\\nflag.Parse()\\n```",
                "afterCode": "```go\\ncmd.Execute()\\n```",
                "takeaway": "Cleaner CLI",
                "backgroundImage": "/background.png"
              },
              "slide4": {
                "headline": "Deep Dive",
                "points": [
                  {"title": "POSIX", "desc": "Standard flags"},
                  {"title": "Shell", "desc": "Completions"},
                  {"title": "Docs", "desc": "Auto markdown"},
                  {"title": "Hooks", "desc": "PreRun hooks"}
                ],
                "backgroundImage": "/background.png"
              },
              "slide5": {
                "headline": "Try Cobra today",
                "quickstart": "go get github.com/spf13/cobra",
                "minimalSetup": "```go\\nroot.Execute()\\n```",
                "resources": [
                  {"label": "Docs", "url": "https://cobra.dev"},
                  {"label": "GitHub", "url": "https://github.com/spf13/cobra"}
                ],
                "ctas": [
                  {"icon": "🔖", "text": "Save"},
                  {"icon": "💬", "text": "Comment"},
                  {"icon": "↗️", "text": "Share"},
                  {"icon": "➕", "text": "Follow"}
                ],
                "backgroundImage": "/background.png"
              }
            }
            """;

    private static final VideoProbe COMPLIANT_PROBE = new VideoProbe(
            1080, 1920, 15.0, "h264", "aac", "yuv420p", 30.0, 2_500_000L, true);

    private static final String TEST_KEY = "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=";

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private JobRepository jobRepository;

    @Autowired
    private BrandKitRepository brandKitRepository;

    @Autowired
    private InstagramAccountRepository accountRepository;

    @Autowired
    private Environment environment;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void cleanup() {
        jobRepository.deleteAll();
        brandKitRepository.deleteAll();
        accountRepository.deleteAll();
    }

    @Test
    void req15_flywayV4ColumnsAndSeparateUploadLimitBindingsExist() throws Exception {
        List<String> columns = jdbcTemplate.queryForList(
                "SELECT LOWER(column_name) FROM information_schema.columns WHERE LOWER(table_name) = 'jobs'",
                String.class);
        assertThat(columns).contains(
                "video_url",
                "cover_url",
                "duration_seconds",
                "video_size_bytes",
                "audio_track_id",
                "reel_spec_json");

        java.util.Properties mainProps = new java.util.Properties();
        try (var in = Files.newInputStream(Path.of("src/main/resources/application.properties"))) {
            mainProps.load(in);
        }
        assertThat(mainProps.getProperty("app.upload.max-image-size")).isEqualTo("${MAX_UPLOAD_FILE_SIZE:15MB}");
        assertThat(mainProps.getProperty("app.upload.max-video-size")).isEqualTo("${MAX_VIDEO_UPLOAD_SIZE:50MB}");
        assertThat(mainProps.getProperty("spring.servlet.multipart.max-file-size")).isEqualTo("${MAX_VIDEO_UPLOAD_SIZE:50MB}");
        assertThat(mainProps.getProperty("spring.servlet.multipart.max-request-size")).isEqualTo("${MAX_UPLOAD_REQUEST_SIZE:60MB}");
        assertThat(mainProps.getProperty("instagram.reel-poll-max-attempts")).isEqualTo("${INSTAGRAM_REEL_POLL_MAX_ATTEMPTS:30}");
        assertThat(mainProps.getProperty("instagram.reel-poll-interval-ms")).isEqualTo("${INSTAGRAM_REEL_POLL_INTERVAL_MS:5000}");
    }

    @Test
    void req01_03_15_reelGenerationValidationAndCarouselResponseFields() throws Exception {
        ReelStoryboardService storyboardService = mock(ReelStoryboardService.class);
        ReelRenderingService renderingService = mock(ReelRenderingService.class);
        when(storyboardService.generateFreshStoryboard(anyString(), anyString(), anyString(), any(Double.class), anyString(), eq(true)))
                .thenReturn(sampleStoryboard());
        when(renderingService.renderReel(any(), any(), any(), any(), any(), any(), eq("FRESH")))
                .thenReturn(new ReelRenderingService.ReelRenderArtifacts(
                        "https://res.cloudinary.com/demo/reel.mp4",
                        "https://res.cloudinary.com/demo/cover.jpg",
                        15.0,
                        2_500_000L,
                        "silent",
                        COMPLIANT_PROBE,
                        3200L,
                        objectMapper.writeValueAsString(
                                new ReelSpecSnapshot("FRESH", sampleStoryboard(), COMPLIANT_PROBE, 3200L, "silent"))));

        InstagramProperties props = new InstagramProperties();
        props.setDryRun(true);
        GenerationService genService = newGenerationService(
                mock(ChatModel.class), mock(StorageService.class), storyboardService, renderingService, mock(VideoRendererClient.class));
        MockMvc mvc = MockMvcBuilders.standaloneSetup(new GenerationController(genService, mock(JobEventService.class), props))
                .setControllerAdvice(new GenerationControllerAdvice())
                .build();

        long before = jobRepository.count();

        // REEL + 1:1 -> 400
        mvc.perform(post("/api/v1/carousels")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "topic": "Go Channels",
                                  "pillar": "Go Bites",
                                  "tone": "educational",
                                  "mediaFormat": "REEL",
                                  "aspectRatio": "1:1"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("9:16")));

        // Out-of-range durations 2 and 61 -> 400
        for (int badDuration : List.of(2, 61)) {
            mvc.perform(post("/api/v1/carousels")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "topic": "Go Channels",
                                      "pillar": "Go Bites",
                                      "tone": "educational",
                                      "mediaFormat": "REEL",
                                      "targetDurationSeconds": %d
                                    }
                                    """.formatted(badDuration)))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.error", containsString("3 and 60")));
        }

        assertThat(jobRepository.count()).isEqualTo(before);

        // Valid REEL sync=true returns 200 with all 6 nullable video fields populated
        MvcResult syncRes = mvc.perform(post("/api/v1/carousels?sync=true")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "topic": "Go Channels",
                                  "pillar": "Go Bites",
                                  "tone": "educational",
                                  "mediaFormat": "REEL",
                                  "targetDurationSeconds": 20
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mediaFormat").value("REEL"))
                .andExpect(jsonPath("$.aspectRatio").value("9:16"))
                .andExpect(jsonPath("$.tenantId").value(1))
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.videoUrl").value("https://res.cloudinary.com/demo/reel.mp4"))
                .andExpect(jsonPath("$.coverUrl").value("https://res.cloudinary.com/demo/cover.jpg"))
                .andExpect(jsonPath("$.durationSeconds").value(15.0))
                .andExpect(jsonPath("$.videoSizeBytes").value(2_500_000L))
                .andExpect(jsonPath("$.audioTrackId").value("silent"))
                .andExpect(jsonPath("$.reelSpecJson").isNotEmpty())
                .andReturn();

        JsonNode body = objectMapper.readTree(syncRes.getResponse().getContentAsString());
        assertThat(body.get("reelSpecJson").asText()).contains("3200").contains("h264");

        // Valid REEL async returns 202 Accepted with aspectRatio 9:16 and tenantId 1
        mvc.perform(post("/api/v1/carousels")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "topic": "Go Context",
                                  "pillar": "Go Bites",
                                  "tone": "educational",
                                  "mediaFormat": "REEL"
                                }
                                """))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.mediaFormat").value("REEL"))
                .andExpect(jsonPath("$.aspectRatio").value("9:16"))
                .andExpect(jsonPath("$.tenantId").value(1));

        // Legacy CAROUSEL response exposes all 6 video fields as null
        Job legacy = jobRepository.saveAndFlush(new Job("Legacy", JobStatus.COMPLETED));
        mvc.perform(get("/api/v1/carousels/{id}", legacy.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.videoUrl").value(nullValue()))
                .andExpect(jsonPath("$.coverUrl").value(nullValue()))
                .andExpect(jsonPath("$.durationSeconds").value(nullValue()))
                .andExpect(jsonPath("$.videoSizeBytes").value(nullValue()))
                .andExpect(jsonPath("$.audioTrackId").value(nullValue()))
                .andExpect(jsonPath("$.reelSpecJson").value(nullValue()));
    }

    @Test
    void req02_audioTracksEndpointProxiesCatalogAndReturns503WhenUnreachable() throws Exception {
        VideoRendererClient client = mock(VideoRendererClient.class);
        when(client.listAudioTracks()).thenReturn(List.of(
                new AudioTrack("lofi-1", "Lo-Fi Pulse", "calm", 32.0, "CC0")));

        JobRepository jobRepository = mock(JobRepository.class);
        MockMvc mvc = MockMvcBuilders.standaloneSetup(new ReelsController(client, jobRepository)).build();
        mvc.perform(get("/api/v1/reels/audio-tracks"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value("lofi-1"))
                .andExpect(jsonPath("$[0].license").value("CC0"));

        when(client.listAudioTracks()).thenThrow(new VideoRendererUnavailableException("video-renderer is unreachable"));
        mvc.perform(get("/api/v1/reels/audio-tracks"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.error", containsString("video-renderer")));
    }

    @Test
    void req04_freshStoryboardClampsScenesDurationsFencesAndHeadlinesAndFailsOnMalformedJson() {
        ChatModel chatModel = mock(ChatModel.class);
        String overlongHeadline = "H".repeat(140);
        String validJson = """
                {
                  "topic": "Go Slices",
                  "caption": "Understanding Go slices",
                  "hashtags": ["#golang", "slices", "backend", "perf", "tips"],
                  "scenes": [
                    {"headline": "%s", "body": "Hook", "code": "```go\\ns := []int{1,2}\\n```", "language": "go", "bullets": [], "durationSeconds": 0.5},
                    {"headline": "Scene 2", "body": "Cap vs len", "code": "", "language": "go", "bullets": ["a","b","c"], "durationSeconds": 12.0},
                    {"headline": "Scene 3", "body": "Summary", "code": "```go\\nappend(s, 3)\\n```", "language": "go", "bullets": [], "durationSeconds": 4.0},
                    {"headline": "Scene 4", "body": "Extra", "code": "", "language": "go", "bullets": [], "durationSeconds": 4.0},
                    {"headline": "Scene 5", "body": "Extra", "code": "", "language": "go", "bullets": [], "durationSeconds": 4.0},
                    {"headline": "Scene 6", "body": "Extra", "code": "", "language": "go", "bullets": [], "durationSeconds": 4.0},
                    {"headline": "Scene 7", "body": "Extra", "code": "", "language": "go", "bullets": [], "durationSeconds": 4.0},
                    {"headline": "Scene 8", "body": "Extra", "code": "", "language": "go", "bullets": [], "durationSeconds": 4.0},
                    {"headline": "Scene 9 trimmed", "body": "Should drop", "code": "", "language": "go", "bullets": [], "durationSeconds": 4.0}
                  ]
                }
                """.formatted(overlongHeadline);
        when(chatModel.call(any(Prompt.class)))
                .thenReturn(new ChatResponse(List.of(new Generation(new AssistantMessage(validJson)))));

        ReelStoryboardService service = new ReelStoryboardService(chatModel);
        ReelStoryboard board = service.generateFreshStoryboard("Go Slices", "Go Bites", "educational", 20.0, null, true);

        assertThat(board.scenes()).hasSize(8);
        assertThat(board.scenes().get(0).headline()).hasSize(100);
        assertThat(board.scenes().get(0).code()).isEqualTo("s := []int{1,2}");
        assertThat(board.scenes().get(0).durationSeconds()).isEqualTo(2.0);
        assertThat(board.scenes().get(1).durationSeconds()).isEqualTo(8.0);
        assertThat(board.totalDurationSeconds()).isBetween(3.0, 60.0);

        when(chatModel.call(any(Prompt.class)))
                .thenReturn(new ChatResponse(List.of(new Generation(new AssistantMessage("{not valid json")))));
        assertThatThrownBy(() -> service.generateFreshStoryboard("Go", "Go Bites", "educational", 20.0, null, true))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("malformed");
    }

    @Test
    void req08_repurposeToReelIsDeterministicZeroLlmAsync202AndRejectsInvalidSources() throws Exception {
        ChatModel chatModel = mock(ChatModel.class);
        ReelStoryboardService storyboardService = new ReelStoryboardService(chatModel);
        ReelRenderingService renderingService = mock(ReelRenderingService.class);
        when(renderingService.renderReel(any(), any(), any(), any(), any(), any(), eq("REPURPOSED")))
                .thenReturn(new ReelRenderingService.ReelRenderArtifacts(
                        "https://res.cloudinary.com/demo/repurposed.mp4",
                        "https://res.cloudinary.com/demo/repurposed-cover.jpg",
                        15.0,
                        2_500_000L,
                        "silent",
                        COMPLIANT_PROBE,
                        2500L,
                        "{}"));

        InstagramProperties props = new InstagramProperties();
        props.setDryRun(true);
        GenerationService genService = newGenerationService(
                chatModel, mock(StorageService.class), storyboardService, renderingService, mock(VideoRendererClient.class));
        MockMvc mvc = MockMvcBuilders.standaloneSetup(new GenerationController(genService, mock(JobEventService.class), props))
                .setControllerAdvice(new GenerationControllerAdvice())
                .build();

        Job source = new Job("spf13/cobra", JobStatus.COMPLETED);
        source.setTenantId(1L);
        source.setMediaFormat("CAROUSEL");
        source.setCarouselJson(LEGACY_FIVE_SLIDE_JSON);
        source = jobRepository.saveAndFlush(source);

        mvc.perform(post("/api/v1/carousels/{jobId}/repurpose", source.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetFormat\":\"REEL\",\"targetDurationSeconds\":20}"))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.mediaFormat").value("REEL"))
                .andExpect(jsonPath("$.aspectRatio").value("9:16"))
                .andExpect(jsonPath("$.sourceJobId").value(source.getId().toString()))
                .andExpect(jsonPath("$.tenantId").value(1));

        // Zero LLM calls!
        verifyNoInteractions(chatModel);

        // Cross-tenant source -> 404 & Pending source -> 400 (neither inserts a new row)
        Job otherTenant = new Job("other", JobStatus.COMPLETED);
        otherTenant.setTenantId(99L);
        otherTenant.setCarouselJson(LEGACY_FIVE_SLIDE_JSON);
        otherTenant = jobRepository.saveAndFlush(otherTenant);

        Job pending = new Job("pending", JobStatus.PENDING);
        pending.setTenantId(1L);
        pending.setCarouselJson(LEGACY_FIVE_SLIDE_JSON);
        pending = jobRepository.saveAndFlush(pending);

        long countBefore = jobRepository.count();
        mvc.perform(post("/api/v1/carousels/{jobId}/repurpose", otherTenant.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetFormat\":\"REEL\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").isNotEmpty());

        mvc.perform(post("/api/v1/carousels/{jobId}/repurpose", pending.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetFormat\":\"REEL\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("COMPLETED")));

        assertThat(jobRepository.count()).isEqualTo(countBefore);
    }

    @Test
    void req09_uploadValidatesProbeBeforeStorageCleansUpCoverOnVideoFailureAndStreamsStorage(@TempDir Path tempDir) throws Exception {
        StorageService storage = mock(StorageService.class);
        VideoRendererClient videoClient = mock(VideoRendererClient.class);

        InstagramProperties props = new InstagramProperties();
        props.setDryRun(true);
        GenerationService genService = newGenerationService(
                mock(ChatModel.class), storage, mock(ReelStoryboardService.class), mock(ReelRenderingService.class), videoClient);
        ReflectionTestUtils.setField(genService, "maxVideoUploadSize", DataSize.ofMegabytes(50));

        MockMvc mvc = MockMvcBuilders.standaloneSetup(new GenerationController(genService, mock(JobEventService.class), props))
                .setControllerAdvice(new GenerationControllerAdvice())
                .build();

        MockMultipartFile mp4 = new MockMultipartFile("files", "reel.mp4", "video/mp4", new byte[]{0, 0, 0, 24, 'f', 't', 'y', 'p'});
        MockMultipartFile mp4Two = new MockMultipartFile("files", "reel2.mp4", "video/mp4", new byte[]{0, 0, 0, 24, 'f', 't', 'y', 'p'});
        MockMultipartFile cover = new MockMultipartFile("cover", "cover.jpg", MediaType.IMAGE_JPEG_VALUE, VALID_JPEG_BYTES);

        // 2 files -> 400, 0 storage calls
        mvc.perform(multipart("/api/v1/carousels/upload")
                        .file(mp4).file(mp4Two)
                        .param("topic", "Two MP4s")
                        .param("mediaFormat", "REEL"))
                .andExpect(status().isBadRequest());

        // Non-compliant probe -> 400, 0 storage calls
        when(videoClient.probeFile(any(Path.class)))
                .thenReturn(new VideoProbe(1080, 1080, 15.0, "h264", "aac", "yuv420p", 30.0, 1000L, true));
        mvc.perform(multipart("/api/v1/carousels/upload")
                        .file(mp4).file(cover)
                        .param("topic", "Wrong aspect")
                        .param("mediaFormat", "REEL"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("1080x1920")));

        verifyNoInteractions(storage);

        // Valid probe, cover succeeds, saveVideo fails -> deleteImage called
        when(videoClient.probeFile(any(Path.class))).thenReturn(COMPLIANT_PROBE);
        when(storage.saveImage(any(byte[].class), anyString())).thenReturn("https://res.cloudinary.com/demo/cover.jpg");
        when(storage.saveVideo(any(Path.class), anyString())).thenThrow(new RuntimeException("Cloudinary video failure"));
        mvc.perform(multipart("/api/v1/carousels/upload")
                        .file(mp4).file(cover)
                        .param("topic", "Partial fail")
                        .param("mediaFormat", "REEL"))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.error", containsString("Cloudinary video failure")));
        verify(storage).deleteImage(anyString());

        // CloudinaryStorageService uses File + resource_type="video" (never byte[])
        Cloudinary cloudinary = mock(Cloudinary.class);
        Uploader uploader = mock(Uploader.class);
        when(cloudinary.uploader()).thenReturn(uploader);
        when(uploader.upload(any(File.class), any(Map.class))).thenReturn(Map.of("secure_url", "https://res.cloudinary.com/demo/v.mp4"));
        Path sampleFile = tempDir.resolve("sample.mp4");
        Files.write(sampleFile, new byte[]{1, 2, 3, 4});
        CloudinaryStorageService cloudStorage = new CloudinaryStorageService(cloudinary);
        assertThat(cloudStorage.saveVideo(sampleFile, "vid-1")).isEqualTo("https://res.cloudinary.com/demo/v.mp4");
        ArgumentCaptor<Map<?, ?>> paramsCaptor = ArgumentCaptor.forClass(Map.class);
        verify(uploader).upload(eq(sampleFile.toFile()), paramsCaptor.capture());
        assertThat(paramsCaptor.getValue().get("resource_type")).isEqualTo("video");

        cloudStorage.deleteVideo("vid-1");
        verify(uploader).destroy(eq("vid-1"), eq(Map.of("resource_type", "video")));

        // LocalStorageService streams/copies MP4 and deletes it cleanly
        LocalStorageService localStorage = new LocalStorageService();
        String localName = "test_reel_" + UUID.randomUUID().toString().substring(0, 8);
        String savedPath = localStorage.saveVideo(sampleFile, localName);
        assertThat(Path.of(savedPath)).exists();
        assertThat(Files.readAllBytes(Path.of(savedPath))).containsExactly(1, 2, 3, 4);
        localStorage.deleteVideo(localName);
        assertThat(Path.of(savedPath)).doesNotExist();

        // Unreachable video-renderer during upload probe -> 503 Service Unavailable
        when(videoClient.probeFile(any(Path.class)))
                .thenThrow(new VideoRendererUnavailableException("video-renderer is unreachable"));
        mvc.perform(multipart("/api/v1/carousels/upload")
                        .file(mp4)
                        .param("topic", "Sidecar down")
                        .param("mediaFormat", "REEL"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.error", containsString("video-renderer")));

        // Partial upload cleanup also runs on IllegalArgumentException after cover uploaded
        StorageService cleanupStorage = mock(StorageService.class);
        when(videoClient.probeFile(any(Path.class))).thenReturn(COMPLIANT_PROBE);
        when(cleanupStorage.saveImage(any(byte[].class), anyString())).thenReturn("https://res.cloudinary.com/demo/c.jpg");
        when(cleanupStorage.saveVideo(any(Path.class), anyString())).thenThrow(new IllegalArgumentException("bad video key"));
        GenerationService cleanupGenService = newGenerationService(
                mock(ChatModel.class), cleanupStorage, mock(ReelStoryboardService.class), mock(ReelRenderingService.class), videoClient);
        MockMvc cleanupMvc = MockMvcBuilders.standaloneSetup(new GenerationController(cleanupGenService, mock(JobEventService.class), props))
                .setControllerAdvice(new GenerationControllerAdvice())
                .build();
        cleanupMvc.perform(multipart("/api/v1/carousels/upload")
                        .file(mp4).file(cover)
                        .param("topic", "IAE cleanup")
                        .param("mediaFormat", "REEL"))
                .andExpect(status().isBadRequest());
        verify(cleanupStorage).deleteImage(anyString());
    }

    @Test
    void reelRenderingRewritesUniqueWrapperIdsAndPageCountersAndDeletesSidecarArtifact() throws Exception {
        RestClient.Builder ssrBuilder = RestClient.builder().baseUrl("http://renderer:3001");
        MockRestServiceServer ssrServer = MockRestServiceServer.bindTo(ssrBuilder).build();
        String ssrDoc = """
                {"html":"<!DOCTYPE html><html><head><style>.slide-wrapper{width:1080px;}</style></head><body><div class=\\"story-stage\\"><div class=\\"slide-wrapper actual-size\\" id=\\"slide-1-wrap\\"><div class=\\"slide-inner\\" id=\\"slide-1\\"><div class=\\"footer-page\\">1 / 1</div></div></div></div></body></html>","slideCount":1,"slideIds":["slide-1"]}
                """;
        for (int i = 0; i < 3; i++) {
            ssrServer.expect(requestTo("http://renderer:3001/render"))
                    .andExpect(method(HttpMethod.POST))
                    .andExpect(org.springframework.test.web.client.match.MockRestRequestMatchers.content()
                            .string(containsString("\"type\":\"PAIN_CURE\"")))
                    .andRespond(withSuccess(ssrDoc, MediaType.APPLICATION_JSON));
        }

        VideoRendererClient videoClient = mock(VideoRendererClient.class);
        ArgumentCaptor<VideoRendererClient.RenderReelRequest> reqCaptor =
                ArgumentCaptor.forClass(VideoRendererClient.RenderReelRequest.class);
        when(videoClient.renderReel(reqCaptor.capture()))
                .thenReturn(new VideoRendererClient.RenderReelResponse(
                        "11111111-1111-4111-8111-111111111111",
                        "/artifacts/11111111-1111-4111-8111-111111111111",
                        null,
                        COMPLIANT_PROBE,
                        2100L,
                        "silent"));

        StorageService storage = mock(StorageService.class);
        when(storage.saveVideo(any(Path.class), anyString())).thenReturn("https://res.cloudinary.com/demo/reel.mp4");

        Constructor<ReelRenderingService> ctor = ReelRenderingService.class.getDeclaredConstructor(
                String.class, RestClient.class, VideoRendererClient.class, StorageService.class, BrandKitRepository.class);
        ctor.setAccessible(true);
        ReelRenderingService service = ctor.newInstance(
                "http://renderer:3001", ssrBuilder.build(), videoClient, storage, brandKitRepository);

        com.instaworkflow.api.dto.SlideBlock block = new com.instaworkflow.api.dto.SlideBlock.PainCureSlide(
                "Hook", "Pain", "Cure", List.of("a", "b", "c"), "/background.png");
        ReelStoryboard board = new ReelStoryboard(
                "Go Channels", "Cap", List.of("go"),
                List.of(
                        new ReelStoryboard.ReelScene("S1", null, null, "go", List.of(), 4.0, block),
                        new ReelStoryboard.ReelScene("S2", null, null, "go", List.of(), 4.0, block),
                        new ReelStoryboard.ReelScene("S3", null, null, "go", List.of(), 4.0, block)),
                false, "none", 12.0);

        ReelRenderingService.ReelRenderArtifacts result = service.renderReel(
                board, "v1", "Go Bites", "educational", null, 1L, "FRESH");

        assertThat(result.videoUrl()).isEqualTo("https://res.cloudinary.com/demo/reel.mp4");
        String html = reqCaptor.getValue().html();
        assertThat(html)
                .contains("id=\"slide-1-wrap\"").contains("id=\"slide-1\"")
                .contains("id=\"slide-2-wrap\"").contains("id=\"slide-2\"")
                .contains("id=\"slide-3-wrap\"").contains("id=\"slide-3\"")
                .contains(">1 / 3<").contains(">2 / 3<").contains(">3 / 3<");
        verify(videoClient).deleteArtifact("11111111-1111-4111-8111-111111111111");
        ssrServer.verify();
    }

    @Test
    void req17_reelTerminalStatusesAreQueryableByMediaFormatForOkr4() throws Exception {
        Job pub1 = saveReelJob(null, "https://res.cloudinary.com/demo/r1.mp4", null);
        pub1.setStatus(JobStatus.PUBLISHED);
        Job pub2 = saveReelJob(null, "https://res.cloudinary.com/demo/r2.mp4", null);
        pub2.setStatus(JobStatus.PUBLISHED);
        Job fail1 = saveReelJob(null, "https://res.cloudinary.com/demo/r3.mp4", null);
        fail1.setStatus(JobStatus.PUBLISH_FAILED);
        Job carousel = new Job("Not a reel", JobStatus.PUBLISHED);
        carousel.setTenantId(1L);
        carousel.setMediaFormat(MediaFormat.CAROUSEL.name());
        jobRepository.saveAllAndFlush(List.of(pub1, pub2, fail1, carousel));

        assertThat(jobRepository.countByMediaFormatAndStatus("REEL", JobStatus.PUBLISHED)).isEqualTo(2L);
        assertThat(jobRepository.countByMediaFormatAndStatus("REEL", JobStatus.PUBLISH_FAILED)).isEqualTo(1L);
        assertThat(jobRepository.countByMediaFormatAndStatus("CAROUSEL", JobStatus.PUBLISHED)).isEqualTo(1L);
    }

    @Test
    void req12_videoRendererClientRetriesOnceOn429After10sAndNamesWorkerOnFailure() throws Exception {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://video-renderer:3002");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        List<Long> sleeps = new ArrayList<>();

        VideoRendererClient client = buildClientWithMockRest("http://video-renderer:3002", "secret", builder.build(), sleeps);
        VideoRendererClient.RenderReelRequest req = new VideoRendererClient.RenderReelRequest(
                "<html/>", List.of("slide-1", "slide-2", "slide-3"), null, List.of(5.0, 5.0, 5.0), "fade", "none", 30, 52_428_800L);

        // First 429 -> sleep 10_000 -> retry 200
        server.expect(requestTo("http://video-renderer:3002/render-reel"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Renderer-Token", "secret"))
                .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"error\":\"busy\"}"));
        server.expect(requestTo("http://video-renderer:3002/render-reel"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("""
                        {
                          "renderId": "11111111-1111-4111-8111-111111111111",
                          "artifactUrl": "/artifacts/11111111-1111-4111-8111-111111111111",
                          "coverUrl": "/artifacts/11111111-1111-4111-8111-111111111111/cover",
                          "probe": {
                            "width": 1080, "height": 1920, "durationSeconds": 15.0,
                            "videoCodec": "h264", "audioCodec": "aac", "pixFmt": "yuv420p",
                            "frameRate": 30, "fileSizeBytes": 2500000, "hasFastStart": true
                          },
                          "renderDurationMs": 4100,
                          "audioTrackUsed": "silent"
                        }
                        """, MediaType.APPLICATION_JSON));

        VideoRendererClient.RenderReelResponse ok = client.renderReel(req);
        assertThat(ok.renderId()).isEqualTo("11111111-1111-4111-8111-111111111111");
        assertThat(sleeps).containsExactly(10_000L);
        server.verify();

        // Double 429 -> throws naming video-renderer
        server.reset();
        sleeps.clear();
        server.expect(requestTo("http://video-renderer:3002/render-reel"))
                .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS).body("{\"error\":\"busy\"}"));
        server.expect(requestTo("http://video-renderer:3002/render-reel"))
                .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS).body("{\"error\":\"still busy\"}"));

        assertThatThrownBy(() -> client.renderReel(req))
                .isInstanceOf(VideoRendererUnavailableException.class)
                .hasMessageContaining("video-renderer");
        assertThat(sleeps).containsExactly(10_000L);
        server.verify();
    }

    @Test
    void req10_11_reelDryRunAccountIsolationAndLiveMetaPollingAndErrorRetention() throws Exception {
        InstagramTokenCryptoService crypto = new InstagramTokenCryptoService(TEST_KEY, "1");
        InstagramAccount active = saveAccount("111000", "@active_reel", "tok-active-secret", crypto,
                Instant.now().plus(30, ChronoUnit.DAYS), false);
        InstagramAccount expired = saveAccount("222000", "@expired_reel", "tok-expired-secret", crypto,
                Instant.now().minus(1, ChronoUnit.DAYS), false);

        InstagramProperties dryProps = new InstagramProperties();
        dryProps.setDryRun(true);
        InstagramCredentialResolver resolver = new InstagramCredentialResolver(accountRepository, brandKitRepository, crypto, dryProps);

        RestClient.Builder dryBuilder = RestClient.builder().baseUrl("https://graph.facebook.com/v25.0");
        MockRestServiceServer dryServer = MockRestServiceServer.bindTo(dryBuilder).build();
        InstagramPublisherService dryPub = buildPublisherWithMockRest(dryProps, dryBuilder.build(), resolver);
        PublisherScheduler dryScheduler = new PublisherScheduler(jobRepository, dryPub, mock(JobEventService.class));

        // Dry-run active account: validates & skips media_publish (stays APPROVED)
        Job activeJob = saveReelJob(active.getId(), "https://res.cloudinary.com/demo/reel.mp4", "https://res.cloudinary.com/demo/cover.jpg");
        dryScheduler.publishJob(activeJob);
        assertThat(jobRepository.findById(activeJob.getId()).orElseThrow().getStatus()).isEqualTo(JobStatus.APPROVED);
        dryServer.verify();

        // Dry-run expired linked account: transitions to PUBLISH_FAILED (redacted)
        Job expiredJob = saveReelJob(expired.getId(), "https://res.cloudinary.com/demo/reel.mp4", null);
        dryScheduler.publishJob(expiredJob);
        Job failedDry = jobRepository.findById(expiredJob.getId()).orElseThrow();
        assertThat(failedDry.getStatus()).isEqualTo(JobStatus.PUBLISH_FAILED);
        assertThat(failedDry.getErrorMessage()).doesNotContain("tok-expired-secret");

        // Live REELS flow: media_type=REELS, share_to_feed=true, cover_url, poll FINISHED -> PUBLISHED
        InstagramProperties liveProps = new InstagramProperties();
        liveProps.setDryRun(false);
        liveProps.setReelPollMaxAttempts(3);
        liveProps.setReelPollIntervalMs(0L);
        InstagramCredentialResolver liveResolver = new InstagramCredentialResolver(accountRepository, brandKitRepository, crypto, liveProps);
        RestClient.Builder liveBuilder = RestClient.builder().baseUrl("https://graph.facebook.com/v25.0");
        MockRestServiceServer liveServer = MockRestServiceServer.bindTo(liveBuilder).build();
        InstagramPublisherService livePub = buildPublisherWithMockRest(liveProps, liveBuilder.build(), liveResolver);

        Job liveJob = saveReelJob(active.getId(), "https://res.cloudinary.com/demo/reel.mp4", "https://res.cloudinary.com/demo/cover.jpg");
        liveServer.expect(requestTo(containsString("/111000/media?")))
                .andExpect(requestTo(containsString("media_type=REELS")))
                .andExpect(requestTo(containsString("share_to_feed=true")))
                .andExpect(requestTo(containsString("cover_url=")))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"id\":\"reel-container-1\"}", MediaType.APPLICATION_JSON));
        liveServer.expect(requestTo(containsString("/reel-container-1?fields=status_code")))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"status_code\":\"IN_PROGRESS\"}", MediaType.APPLICATION_JSON));
        liveServer.expect(requestTo(containsString("/reel-container-1?fields=status_code")))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"status_code\":\"FINISHED\"}", MediaType.APPLICATION_JSON));
        liveServer.expect(requestTo(containsString("/111000/media_publish")))
                .andExpect(requestTo(containsString("creation_id=reel-container-1")))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"id\":\"reel-media-99\"}", MediaType.APPLICATION_JSON));

        livePub.publish(liveJob);
        Job published = jobRepository.findById(liveJob.getId()).orElseThrow();
        assertThat(published.getInstagramContainerId()).isEqualTo("reel-container-1");
        assertThat(published.getInstagramMediaId()).isEqualTo("reel-media-99");
        liveServer.verify();

        // Live ERROR status retains instagramContainerId and fails cleanly via PublisherScheduler
        liveServer.reset();
        Job errJob = saveReelJob(active.getId(), "https://res.cloudinary.com/demo/reel.mp4", null);
        PublisherScheduler liveScheduler = new PublisherScheduler(jobRepository, livePub, mock(JobEventService.class));
        liveServer.expect(requestTo(containsString("/111000/media?")))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"id\":\"reel-container-err\"}", MediaType.APPLICATION_JSON));
        liveServer.expect(requestTo(containsString("/reel-container-err?fields=status_code")))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"status_code\":\"ERROR\"}", MediaType.APPLICATION_JSON));

        liveScheduler.publishJob(errJob);
        Job errSaved = jobRepository.findById(errJob.getId()).orElseThrow();
        assertThat(errSaved.getStatus()).isEqualTo(JobStatus.PUBLISH_FAILED);
        assertThat(errSaved.getInstagramContainerId()).isEqualTo("reel-container-err");
        assertThat(errSaved.getErrorMessage()).contains("ERROR").doesNotContain("tok-active-secret");
        liveServer.verify();
    }

    private ReelStoryboard sampleStoryboard() {
        return new ReelStoryboard(
                "Go Channels",
                "Quick intro to Go channels",
                List.of("golang", "concurrency"),
                List.of(
                        new ReelStoryboard.ReelScene("Hook", "Why channels?", null, "go", List.of(), 4.0, null),
                        new ReelStoryboard.ReelScene("Code", "Send and recv", "ch <- 1", "go", List.of(), 5.0, null),
                        new ReelStoryboard.ReelScene("Wrap", "Use select", null, "go", List.of(), 3.5, null)),
                true,
                "none",
                15.0);
    }

    private GenerationService newGenerationService(
            ChatModel chatModel,
            StorageService storage,
            ReelStoryboardService storyboardService,
            ReelRenderingService renderingService,
            VideoRendererClient videoClient) {
        return new GenerationService(
                chatModel,
                mock(RenderingService.class),
                storage,
                jobRepository,
                mock(GitHubMetadataService.class),
                mock(JobEventService.class),
                new CodeValidationService(),
                mock(NotificationService.class),
                mock(PublisherScheduler.class),
                brandKitRepository,
                accountRepository,
                storyboardService,
                renderingService,
                videoClient);
    }

    private InstagramAccount saveAccount(
            String igUserId,
            String handle,
            String token,
            InstagramTokenCryptoService crypto,
            Instant expiresAt,
            boolean disconnected) {
        UUID id = UUID.randomUUID();
        Instant now = Instant.now();
        InstagramAccount acc = new InstagramAccount();
        acc.setId(id);
        acc.setTenantId(1L);
        acc.setIgUserId(igUserId);
        acc.setHandle(handle);
        acc.setStatus(disconnected ? InstagramAccountStoredStatus.DISCONNECTED : InstagramAccountStoredStatus.ACTIVE);
        acc.setTokenExpiresAt(expiresAt);
        if (!disconnected) {
            acc.setEncryptedAccessToken(crypto.encrypt(token, 1L, id));
            acc.setTokenUpdatedAt(now);
        }
        acc.setCreatedAt(now);
        acc.setUpdatedAt(now);
        return accountRepository.saveAndFlush(acc);
    }

    private Job saveReelJob(UUID accountId, String videoUrl, String coverUrl) throws Exception {
        Job job = new Job("Reel Publish Test", JobStatus.APPROVED);
        job.setTenantId(1L);
        job.setMediaFormat(MediaFormat.REEL.name());
        job.setAspectRatio("9:16");
        job.setInstagramAccountId(accountId);
        job.setVideoUrl(videoUrl);
        job.setCoverUrl(coverUrl);
        job.setDurationSeconds(15.0);
        job.setVideoSizeBytes(2_500_000L);
        job.setAudioTrackId("silent");
        job.setReelSpecJson(objectMapper.writeValueAsString(
                new ReelSpecSnapshot("FRESH", sampleStoryboard(), COMPLIANT_PROBE, 3000L, "silent")));
        return jobRepository.saveAndFlush(job);
    }

    private VideoRendererClient buildClientWithMockRest(
            String baseUrl, String token, RestClient restClient, List<Long> sleeps) throws Exception {
        Constructor<VideoRendererClient> ctor = VideoRendererClient.class.getDeclaredConstructor(
                String.class, String.class, RestClient.class, java.util.function.LongConsumer.class, long.class);
        ctor.setAccessible(true);
        java.util.function.LongConsumer sleeper = sleeps::add;
        return ctor.newInstance(baseUrl, token, restClient, sleeper, 10_000L);
    }

    private InstagramPublisherService buildPublisherWithMockRest(
            InstagramProperties props, RestClient restClient, InstagramCredentialResolver resolver) throws Exception {
        Constructor<InstagramPublisherService> ctor = InstagramPublisherService.class.getDeclaredConstructor(
                InstagramProperties.class, RestClient.class, JobRepository.class, InstagramCredentialResolver.class);
        ctor.setAccessible(true);
        return ctor.newInstance(props, restClient, jobRepository, resolver);
    }
}
