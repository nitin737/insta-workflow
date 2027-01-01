package com.instaworkflow.api;

import com.instaworkflow.api.config.InstagramProperties;
import com.instaworkflow.api.controller.GenerationController;
import com.instaworkflow.api.controller.GenerationControllerAdvice;
import com.instaworkflow.api.dto.CarouselData;
import com.instaworkflow.api.dto.DeckFormat;
import com.instaworkflow.api.dto.GenerationRequest;
import com.instaworkflow.api.dto.SlideBlock;
import com.instaworkflow.api.dto.SlideCta;
import com.instaworkflow.api.dto.SlidePoint;
import com.instaworkflow.api.dto.SlideResource;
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
import com.instaworkflow.api.service.storage.StorageService;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.thymeleaf.TemplateEngine;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class DynamicDeckFormatsTests {

    private GenerationService buildGenerationService(
            ChatModel chatModel,
            RenderingService renderingService,
            JobRepository jobRepository,
            GitHubMetadataService gitHubMetadataService,
            boolean exportPdfEnabled) {
        GenerationService service = new GenerationService(
                chatModel,
                renderingService,
                mock(StorageService.class),
                jobRepository,
                gitHubMetadataService,
                mock(JobEventService.class),
                new CodeValidationService(),
                mock(NotificationService.class),
                mock(PublisherScheduler.class));
        ReflectionTestUtils.setField(service, "promptResource",
                new ClassPathResource("prompts/carousel-generation-prompt.st"));
        ReflectionTestUtils.setField(service, "exportPdfEnabled", exportPdfEnabled);
        return service;
    }

    private MockMvc buildStandaloneController(GenerationService generationService) {
        InstagramProperties props = new InstagramProperties();
        props.setDryRun(true);
        GenerationController controller = new GenerationController(
                generationService, mock(JobEventService.class), props);
        return MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GenerationControllerAdvice())
                .build();
    }

    private ChatResponse chatResponse(String json) {
        return new ChatResponse(List.of(new Generation(new AssistantMessage(json))));
    }

    private String buildDynamicSlidesJson(String topic, int count) {
        List<String> slideEntries = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            if (i == 0) {
                slideEntries.add("""
                        {"type":"PAIN_CURE","headline":"Hook %d","pain":"Hard way","cure":"Clean way","features":["A: 1","B: 2","C: 3"]}
                        """.formatted(i + 1).trim());
            } else if (i == count - 1) {
                slideEntries.add("""
                        {"type":"QUICKSTART_CTA","headline":"Try it","quickstart":"go test ./...","minimalSetup":"package main","language":"go","resources":[{"label":"Docs","url":"https://go.dev"}],"ctas":[{"icon":"S","text":"Save"}]}
                        """.trim());
            } else if (i % 2 == 1) {
                slideEntries.add("""
                        {"type":"CODE_DIFF","headline":"Step %d","beforeCode":"x := 1","afterCode":"y := 2","takeaway":"Cleaner","language":"go"}
                        """.formatted(i + 1).trim());
            } else {
                slideEntries.add("""
                        {"type":"DEEP_DIVE_GRID","headline":"Details %d","points":[{"title":"P1","desc":"D1"},{"title":"P2","desc":"D2"}]}
                        """.formatted(i + 1).trim());
            }
        }
        return """
                {
                  "topic": "%s",
                  "caption": "Learn %s in minutes. Which tip helped most?",
                  "hashtags": ["golang", "backend", "coding", "software", "devtools"],
                  "slides": [%s]
                }
                """.formatted(topic, topic, String.join(",", slideEntries));
    }

    private String legacyCarouselJson() {
        return """
                {
                  "topic": "spf13/cobra",
                  "caption": "Build modern Go CLIs with Cobra.",
                  "hashtags": ["golang", "cli", "cobra", "opensource", "devtools"],
                  "slide1": {
                    "owner": "spf13",
                    "repo": "cobra",
                    "stars": "39k",
                    "bigTitle": "Cobra",
                    "highlightedText": "Go",
                    "description": "Modern CLI apps",
                    "about": "CLI commander",
                    "tags": ["go"],
                    "license": "Apache-2.0",
                    "activity": "Active",
                    "watchers": 500,
                    "forks": 2900,
                    "latestRelease": "v1.8.1",
                    "contributorsCount": 280,
                    "langGoPct": 98.7,
                    "langOtherPct": 1.3
                  },
                  "slide2": {
                    "headline": "Why Cobra?",
                    "pain": "Raw flag parsing",
                    "cure": "Structured commands",
                    "features": ["A: 1", "B: 2", "C: 3"]
                  },
                  "slide3": {
                    "headline": "Before & After",
                    "beforeCode": "flag.Parse()",
                    "afterCode": "rootCmd.Execute()",
                    "takeaway": "Scales cleanly"
                  },
                  "slide4": {
                    "headline": "Deep Dive",
                    "points": [
                      {"title": "1", "desc": "a"},
                      {"title": "2", "desc": "b"},
                      {"title": "3", "desc": "c"},
                      {"title": "4", "desc": "d"}
                    ]
                  },
                  "slide5": {
                    "headline": "Start",
                    "quickstart": "go get github.com/spf13/cobra",
                    "minimalSetup": "package main",
                    "resources": [
                      {"label": "Docs", "url": "https://cobra.dev"},
                      {"label": "GitHub", "url": "https://github.com/spf13/cobra"}
                    ],
                    "ctas": [
                      {"icon": "S", "text": "Save"},
                      {"icon": "C", "text": "Comment"},
                      {"icon": "L", "text": "Like"},
                      {"icon": "R", "text": "Share"}
                    ]
                  }
                }
                """;
    }

    @Test
    void legacyRequestWithoutDeckFormatUsesLegacyPromptAndGitHubGrounding() throws Exception {
        ChatModel chatModel = mock(ChatModel.class);
        GitHubMetadataService gh = mock(GitHubMetadataService.class);
        when(gh.fetchRepoStats("spf13/cobra")).thenReturn(Optional.empty());
        when(chatModel.call(any(Prompt.class))).thenReturn(chatResponse(legacyCarouselJson()));

        GenerationService service = buildGenerationService(
                chatModel, mock(RenderingService.class), mock(JobRepository.class), gh, false);
        MockMvc mockMvc = buildStandaloneController(service);

        mockMvc.perform(get("/api/v1/carousels/json")
                        .param("topic", "spf13/cobra")
                        .param("pillar", "Go Bites")
                        .param("tone", "educational"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slide1.owner").value("spf13"))
                .andExpect(jsonPath("$.slide1.repo").value("cobra"))
                .andExpect(jsonPath("$.slide5.headline").value("Start"))
                .andExpect(jsonPath("$.slides").doesNotExist());

        ArgumentCaptor<Prompt> promptCaptor = ArgumentCaptor.forClass(Prompt.class);
        verify(chatModel).call(promptCaptor.capture());
        assertThat(promptCaptor.getValue().getContents()).contains("Slide 1 (GitHub Repo Card)");
        verify(gh).fetchRepoStats("spf13/cobra");
    }

    @Test
    void tutorialWithExplicitSlideCountSkipsGitHubGroundingAndReturnsRequestedSlides() throws Exception {
        ChatModel chatModel = mock(ChatModel.class);
        GitHubMetadataService gh = mock(GitHubMetadataService.class);
        when(chatModel.call(any(Prompt.class)))
                .thenReturn(chatResponse(buildDynamicSlidesJson("Go channels explained", 7)));

        GenerationService service = buildGenerationService(
                chatModel, mock(RenderingService.class), mock(JobRepository.class), gh, false);
        MockMvc mockMvc = buildStandaloneController(service);

        mockMvc.perform(get("/api/v1/carousels/json")
                        .param("topic", "Go channels explained")
                        .param("pillar", "Go Bites")
                        .param("tone", "educational")
                        .param("deckFormat", "TUTORIAL")
                        .param("slideCount", "7"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slides.length()").value(7))
                .andExpect(jsonPath("$.slides[0].type").value("PAIN_CURE"))
                .andExpect(jsonPath("$.slides[6].type").value("QUICKSTART_CTA"))
                .andExpect(jsonPath("$.slide1").doesNotExist())
                .andExpect(jsonPath("$.caption").isNotEmpty())
                .andExpect(jsonPath("$.hashtags.length()").value(5));

        ArgumentCaptor<Prompt> promptCaptor = ArgumentCaptor.forClass(Prompt.class);
        verify(chatModel).call(promptCaptor.capture());
        assertThat(promptCaptor.getValue().getContents())
                .contains("Deck Format: TUTORIAL")
                .contains("EXACTLY 7 slides");
        verifyNoInteractions(gh);
    }

    @Test
    void nonRepoTopicWithSlashDefaultsToSixSlidesAndNeverCallsGitHubGrounding() {
        ChatModel chatModel = mock(ChatModel.class);
        GitHubMetadataService gh = mock(GitHubMetadataService.class);
        when(chatModel.call(any(Prompt.class)))
                .thenReturn(chatResponse(buildDynamicSlidesJson("CI/CD pipelines", 6)));

        GenerationService service = buildGenerationService(
                chatModel, mock(RenderingService.class), mock(JobRepository.class), gh, false);

        CarouselData result = service.generateCarouselJSON(GenerationRequest.builder()
                .topic("CI/CD pipelines")
                .pillar("DevOps")
                .tone("practical")
                .deckFormat("TUTORIAL")
                .build());

        assertThat(result.slides()).hasSize(6);
        assertThat(result.slide1()).isNull();
        ArgumentCaptor<Prompt> promptCaptor = ArgumentCaptor.forClass(Prompt.class);
        verify(chatModel).call(promptCaptor.capture());
        assertThat(promptCaptor.getValue().getContents()).contains("EXACTLY 6 slides");
        verify(gh, never()).fetchRepoStats(anyString());
    }

    @ParameterizedTest
    @EnumSource(value = DeckFormat.class, names = {"TUTORIAL", "COMPARISON", "DIAGRAM_EXPLAINER", "LISTICLE"})
    void allNonRepoFormatsSelectDistinctPromptTemplatesAndReturnValidSlides(DeckFormat format) {
        ChatModel chatModel = mock(ChatModel.class);
        GitHubMetadataService gh = mock(GitHubMetadataService.class);
        when(chatModel.call(any(Prompt.class)))
                .thenReturn(chatResponse(buildDynamicSlidesJson("Async Patterns", 5)));

        GenerationService service = buildGenerationService(
                chatModel, mock(RenderingService.class), mock(JobRepository.class), gh, false);

        CarouselData data = service.generateCarouselJSON(GenerationRequest.builder()
                .topic("Async Patterns")
                .pillar("Go Bites")
                .tone("educational")
                .deckFormat(format.name())
                .slideCount(5)
                .build());

        assertThat(data.slides()).hasSize(5);
        assertThat(data.caption()).isNotBlank();
        assertThat(data.hashtags()).hasSizeBetween(5, 8);

        ArgumentCaptor<Prompt> promptCaptor = ArgumentCaptor.forClass(Prompt.class);
        verify(chatModel).call(promptCaptor.capture());
        assertThat(promptCaptor.getValue().getContents())
                .contains("Deck Format: " + format.name())
                .contains("EXACTLY 5 slides");
        verifyNoInteractions(gh);
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "topic=Go&deckFormat=UNKNOWN",
            "topic=Go&deckFormat=REPO-CARD-LEGACY",
            "topic=Go&deckFormat=TUTORIAL&slideCount=2",
            "topic=Go&deckFormat=COMPARISON&slideCount=11",
            "topic=Go&deckFormat=LISTICLE&slideCount=abc"
    })
    void getJsonRejectsInvalidDeckFormatOrSlideCountWithoutCallingLlm(String query) throws Exception {
        GenerationService service = mock(GenerationService.class);
        MockMvc mockMvc = buildStandaloneController(service);

        mockMvc.perform(get("/api/v1/carousels/json?" + query))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").isNotEmpty());

        verifyNoInteractions(service);
    }

    @Test
    void postCarouselsRejectsInvalidDeckFormatAndSlideCountWithoutCallingService() throws Exception {
        GenerationService service = mock(GenerationService.class);
        MockMvc mockMvc = buildStandaloneController(service);

        mockMvc.perform(post("/api/v1/carousels")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"topic":"Go","pillar":"Go Bites","tone":"educational","deckFormat":"UNKNOWN"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("deckFormat")));

        mockMvc.perform(post("/api/v1/carousels")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"topic":"Go","pillar":"Go Bites","tone":"educational","deckFormat":"TUTORIAL","slideCount":2}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("slideCount")));

        mockMvc.perform(post("/api/v1/carousels")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"topic":"Go","pillar":"Go Bites","tone":"educational","deckFormat":"LISTICLE","slideCount":11}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("slideCount")));

        mockMvc.perform(post("/api/v1/carousels")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"topic":"Go","pillar":"Go Bites","tone":"educational","deckFormat":"TUTORIAL","slideCount":"abc"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("slideCount")));

        verifyNoInteractions(service);
    }

    @Test
    void postListiclePersistsDefaultTenantIdOnCreatedJob() throws Exception {
        JobRepository jobRepository = mock(JobRepository.class);
        when(jobRepository.save(any(Job.class))).thenAnswer(inv -> {
            Job j = inv.getArgument(0);
            if (j.getId() == null) {
                j.setId(UUID.randomUUID());
            }
            return j;
        });

        GenerationService service = buildGenerationService(
                mock(ChatModel.class), mock(RenderingService.class), jobRepository, mock(GitHubMetadataService.class), false);
        MockMvc mockMvc = buildStandaloneController(service);

        mockMvc.perform(post("/api/v1/carousels")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"topic":"5 Go mistakes","pillar":"Go Bites","tone":"educational","deckFormat":"LISTICLE","slideCount":6}
                                """))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.tenantId").value(1));

        ArgumentCaptor<Job> jobCaptor = ArgumentCaptor.forClass(Job.class);
        verify(jobRepository).save(jobCaptor.capture());
        assertThat(jobCaptor.getValue().getTenantId()).isEqualTo(1L);
    }

    @Test
    void codeValidationSanitizesSlideBlockFencesAndWarnsOnUnbalancedDelimiters() {
        CodeValidationService validator = new CodeValidationService();
        CarouselData data = CarouselData.builder()
                .topic("Go concurrency")
                .slides(List.of(
                        new SlideBlock.PainCureSlide("Hook", "Pain", "Cure", List.of("A", "B", "C"), null),
                        new SlideBlock.CodeDiffSlide(
                                "Diff",
                                "```go\npackage main\nfunc   main() { }\n```",
                                "func broken( {",
                                "Keep it simple",
                                "go",
                                null),
                        new SlideBlock.QuickstartCtaSlide(
                                "Start",
                                "go run .",
                                "```go\npackage main\n```",
                                "go",
                                List.of(new SlideResource("Docs", "https://go.dev")),
                                List.of(new SlideCta("S", "Save")),
                                null)
                ))
                .build();

        CodeValidationService.ValidationResult res = validator.sanitizeAndValidate(data, "Go Bites", DeckFormat.TUTORIAL);

        SlideBlock.CodeDiffSlide diff = (SlideBlock.CodeDiffSlide) res.data().slides().get(1);
        assertThat(diff.beforeCode()).doesNotContain("```");
        assertThat(diff.afterCode()).isEqualTo("func broken( {");
        SlideBlock.QuickstartCtaSlide cta = (SlideBlock.QuickstartCtaSlide) res.data().slides().get(2);
        assertThat(cta.minimalSetup()).isEqualTo("package main");
        assertThat(res.warnings()).anyMatch(w -> w.contains("slides[1].afterCode"));
    }

    @Test
    void codeValidationRejectsMissingEmptyAndOutOfRangeNonRepoSlidesAndAllowsLegacyNullSlides() {
        CodeValidationService validator = new CodeValidationService();

        CarouselData legacy = CarouselData.builder().topic("spf13/cobra").slides(null).build();
        assertThat(validator.sanitizeAndValidate(legacy, "Go Bites", DeckFormat.REPO_CARD_LEGACY).data().slides())
                .isNull();

        SlideBlock sample = new SlideBlock.DeepDiveGridSlide("H", List.of(new SlidePoint("T", "D")), null);

        assertThatThrownBy(() -> validator.sanitizeAndValidate(
                CarouselData.builder().topic("t").slides(null).build(), "Go", DeckFormat.TUTORIAL))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("TUTORIAL")
                .hasMessageContaining("0");

        assertThatThrownBy(() -> validator.sanitizeAndValidate(
                CarouselData.builder().topic("t").slides(List.of()).build(), "Go", DeckFormat.COMPARISON))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("COMPARISON")
                .hasMessageContaining("0");

        assertThatThrownBy(() -> validator.sanitizeAndValidate(
                CarouselData.builder().topic("t").slides(List.of(sample, sample)).build(), "Go", DeckFormat.LISTICLE))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("LISTICLE")
                .hasMessageContaining("2");

        List<SlideBlock> eleven = new ArrayList<>();
        for (int i = 0; i < 11; i++) {
            eleven.add(sample);
        }
        assertThatThrownBy(() -> validator.sanitizeAndValidate(
                CarouselData.builder().topic("t").slides(eleven).build(), "Go", DeckFormat.DIAGRAM_EXPLAINER))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("DIAGRAM_EXPLAINER")
                .hasMessageContaining("11");
    }

    @Test
    void unsupportedSlideTypeInLlmResponseFailsWithFormatAndSlideCount() {
        ChatModel chatModel = mock(ChatModel.class);
        when(chatModel.call(any(Prompt.class))).thenReturn(chatResponse("""
                {
                  "topic": "Bad Deck",
                  "caption": "cap",
                  "hashtags": ["a", "b", "c", "d", "e"],
                  "slides": [{"type": "NOT_A_REAL_SLIDE", "headline": "Oops"}]
                }
                """));

        GenerationService service = buildGenerationService(
                chatModel, mock(RenderingService.class), mock(JobRepository.class), mock(GitHubMetadataService.class), false);

        assertThatThrownBy(() -> service.generateCarouselJSON(GenerationRequest.builder()
                .topic("Bad Deck")
                .pillar("Go Bites")
                .tone("educational")
                .deckFormat("LISTICLE")
                .slideCount(4)
                .build()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("LISTICLE")
                .hasMessageContaining("4");
    }

    @Test
    void renderingServiceFailsLoudlyWhenSidecarMissingOrUnreachableForVariableLengthDeck() throws IOException {
        CarouselData variableDeck = CarouselData.builder()
                .topic("HTTP/2 vs HTTP/3")
                .slides(List.of(
                        new SlideBlock.PainCureSlide("H1", "P", "C", List.of("a", "b", "c"), null),
                        new SlideBlock.DeepDiveGridSlide("H2", List.of(new SlidePoint("T", "D")), null),
                        new SlideBlock.QuickstartCtaSlide("H3", "curl --http3", "", "bash", List.of(), List.of(), null)))
                .build();

        RenderingService unconfigured = new RenderingService(
                mock(TemplateEngine.class), mock(StorageService.class), null, "", 8081, false);
        assertThatThrownBy(() -> unconfigured.renderCarouselWithArtifacts(variableDeck, "v1", "Go Bites", "educational", false))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("SSR renderer")
                .hasMessageContaining("variable-length");

        HttpServer failingServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        failingServer.createContext("/render", exchange -> {
            byte[] body = "Internal Server Error".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(500, body.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(body);
            }
        });
        failingServer.start();
        try {
            String url = "http://127.0.0.1:" + failingServer.getAddress().getPort();
            RenderingService failingRenderer = new RenderingService(
                    mock(TemplateEngine.class), mock(StorageService.class), null, url, 8081, false);
            assertThatThrownBy(() -> failingRenderer.renderCarouselWithArtifacts(variableDeck, "v1", "Go Bites", "educational", false))
                    .isInstanceOf(IllegalStateException.class)
                    .hasMessageContaining("SSR renderer")
                    .hasMessageContaining("variable-length");
        } finally {
            failingServer.stop(0);
        }
    }

    @Test
    void executeJobPipelineRespectsExportPdfConfiguration() {
        ChatModel chatModel = mock(ChatModel.class);
        when(chatModel.call(any(Prompt.class)))
                .thenReturn(chatResponse(buildDynamicSlidesJson("Go contexts", 4)));

        RenderingService renderingService = mock(RenderingService.class);
        when(renderingService.renderCarouselWithArtifacts(any(), any(), any(), any(), eq(false)))
                .thenReturn(new RenderingService.RenderArtifacts(List.of("u1", "u2", "u3", "u4"), null, 95, "ok"));

        JobRepository jobRepository = mock(JobRepository.class);
        UUID jobId = UUID.randomUUID();
        when(jobRepository.save(any(Job.class))).thenAnswer(inv -> {
            Job j = inv.getArgument(0);
            if (j.getId() == null) {
                j.setId(jobId);
            }
            return j;
        });
        when(jobRepository.findById(jobId)).thenAnswer(inv -> {
            Job j = new Job("Go contexts", JobStatus.PENDING);
            j.setId(jobId);
            j.setTenantId(1L);
            return Optional.of(j);
        });
        when(jobRepository.existsById(jobId)).thenReturn(true);
        when(jobRepository.updateStatusIfPresent(eq(jobId), any(JobStatus.class))).thenReturn(1);

        GenerationService service = buildGenerationService(
                chatModel, renderingService, jobRepository, mock(GitHubMetadataService.class), false);

        Job result = service.processGeneration(GenerationRequest.builder()
                .topic("Go contexts")
                .pillar("Go Bites")
                .tone("educational")
                .deckFormat("TUTORIAL")
                .slideCount(4)
                .build(), 1L);

        assertThat(result.getStatus()).isEqualTo(JobStatus.COMPLETED);
        verify(renderingService).renderCarouselWithArtifacts(
                any(CarouselData.class), any(), eq("Go Bites"), eq("educational"), eq(false));
    }

    @Test
    void legacySidecarIllegalStateExceptionStillFallsBackToThymeleaf() {
        org.springframework.web.client.RestClient throwingClient = mock(org.springframework.web.client.RestClient.class);
        when(throwingClient.post()).thenThrow(new IllegalStateException("sidecar client state error"));

        RenderingService service = new RenderingService(
                mock(TemplateEngine.class), mock(StorageService.class), null, "http://127.0.0.1:3001", 8081, false);
        ReflectionTestUtils.setField(service, "rendererClient", throwingClient);

        CarouselData legacyDeck = CarouselData.builder().topic("spf13/cobra").build();
        Object legacyResult = ReflectionTestUtils.invokeMethod(
                service, "tryRenderViaSidecar", legacyDeck, "v1", "Go Bites", "educational", "carousel", false);
        assertThat(legacyResult).isNull();

        assertThatThrownBy(() -> ReflectionTestUtils.invokeMethod(
                service, "tryRenderViaSidecar", legacyDeck, "v1", "Go Bites", "educational", "carousel", true))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("sidecar client state error");
    }
}
