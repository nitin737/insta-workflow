package com.instaworkflow.api;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.config.InstagramProperties;
import com.instaworkflow.api.controller.GenerationController;
import com.instaworkflow.api.controller.GenerationControllerAdvice;
import com.instaworkflow.api.dto.CarouselData;
import com.instaworkflow.api.dto.MediaFormat;
import com.instaworkflow.api.entity.BrandKitEntity;
import com.instaworkflow.api.entity.InstagramAccount;
import com.instaworkflow.api.entity.InstagramAccountStoredStatus;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.repository.BrandKitRepository;
import com.instaworkflow.api.repository.InstagramAccountRepository;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.repository.PostInsightRepository;
import com.instaworkflow.api.service.CodeValidationService;
import com.instaworkflow.api.service.GenerationService;
import com.instaworkflow.api.service.GitHubMetadataService;
import com.instaworkflow.api.service.InstagramCredentialResolver;
import com.instaworkflow.api.service.InstagramPublisherService;
import com.instaworkflow.api.service.InstagramTokenCryptoService;
import com.instaworkflow.api.service.JobEventService;
import com.instaworkflow.api.service.NotificationService;
import com.instaworkflow.api.service.PublisherScheduler;
import com.instaworkflow.api.service.RenderingService;
import com.instaworkflow.api.service.storage.StorageService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

import java.lang.reflect.Constructor;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@TestPropertySource(properties = {
        "instagram.encryption.key=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
        "instagram.encryption.key-version=1"
})
class FormatAwarePublishAndRepurposeTests {

    private static final String BASE_URL = "https://graph.facebook.com/v25.0";
    private static final String TOKEN_A = "EAAG-STORY-SECRET-A-11111";
    private static final String TOKEN_B = "EAAG-STORY-SECRET-B-22222";
    private static final String JPEG_URL = "https://res.cloudinary.com/demo/image/upload/frame.jpg";

    private static final String LEGACY_FIVE_SLIDE_JSON = """
            {
              "topic": "spf13/cobra",
              "caption": "Build clean Go CLIs with Cobra.",
              "hashtags": ["golang", "cli", "cobra", "dev", "opensource"],
              "slide1": {"owner": "spf13", "repo": "cobra", "stars": "39k", "bigTitle": "Cobra", "highlightedText": "Go", "description": "CLI library"},
              "slide2": {"headline": "Why Cobra", "pain": "Manual flag parsing", "cure": "Subcommand tree", "features": ["a","b","c"]},
              "slide3": {"headline": "Code Diff", "beforeCode": "flag.Parse()", "afterCode": "rootCmd.Execute()", "takeaway": "Clean"},
              "slide4": {"headline": "Deep Dive", "points": [{"title":"1","desc":"a"},{"title":"2","desc":"b"},{"title":"3","desc":"c"},{"title":"4","desc":"d"}]},
              "slide5": {"headline": "Get Started", "quickstart": "go get github.com/spf13/cobra", "minimalSetup": "package main", "resources": [{"label":"GitHub","url":"github.com/spf13/cobra"},{"label":"Docs","url":"cobra.dev"}], "ctas": [{"icon":"1","text":"a"},{"icon":"2","text":"b"},{"icon":"3","text":"c"},{"icon":"4","text":"d"}]}
            }
            """;

    private static final String DYNAMIC_SLIDES_JSON = """
            {
              "topic": "Go Contexts",
              "caption": "Cancel goroutines cleanly.",
              "hashtags": ["golang", "concurrency", "backend", "tips", "dev"],
              "slides": [
                {"type": "PAIN_CURE", "headline": "Why Context", "pain": "Leaks", "cure": "Cancellation", "features": ["a","b","c"]},
                {"type": "DIAGRAM", "headline": "Tree Flow", "nodes": [{"id":"a","label":"Root"},{"id":"b","label":"Child"}], "edges": [{"from":"a","to":"b","label":"cancel"}]},
                {"type": "QUICKSTART_CTA", "headline": "Try It", "quickstart": "ctx, cancel := context.WithCancel(bg)", "minimalSetup": "defer cancel()"}
              ]
            }
            """;

    @Autowired
    private InstagramAccountRepository accountRepository;

    @Autowired
    private BrandKitRepository brandKitRepository;

    @Autowired
    private JobRepository jobRepository;

    @Autowired
    private PostInsightRepository postInsightRepository;

    @Autowired
    private InstagramTokenCryptoService cryptoService;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void setUp() {
        postInsightRepository.deleteAll();
        jobRepository.deleteAll();
        brandKitRepository.deleteAll();
        accountRepository.deleteAll();
    }

    private InstagramPublisherService buildPublisher(
            InstagramProperties props,
            RestClient restClient,
            JobRepository repo,
            InstagramCredentialResolver resolver) throws Exception {
        Constructor<InstagramPublisherService> ctor = InstagramPublisherService.class.getDeclaredConstructor(
                InstagramProperties.class,
                RestClient.class,
                JobRepository.class,
                InstagramCredentialResolver.class);
        ctor.setAccessible(true);
        return ctor.newInstance(props, restClient, repo, resolver);
    }

    private InstagramProperties liveProps(String accountId, String token) {
        InstagramProperties props = new InstagramProperties();
        props.setApiUrl(BASE_URL);
        props.setDryRun(false);
        props.setPollMaxAttempts(3);
        props.setPollIntervalMs(0L);
        props.getAccount().setId(accountId);
        props.getAccess().setToken(token);
        return props;
    }

    private InstagramAccount saveAccount(
            String igUserId, String handle, String token,
            InstagramAccountStoredStatus status, Instant expiresAt) {
        UUID id = UUID.randomUUID();
        Instant now = Instant.now();
        InstagramAccount acc = new InstagramAccount();
        acc.setId(id);
        acc.setTenantId(1L);
        acc.setIgUserId(igUserId);
        acc.setHandle(handle);
        acc.setStatus(status);
        if (token != null) {
            acc.setEncryptedAccessToken(cryptoService.encrypt(token, 1L, id));
            acc.setTokenUpdatedAt(now);
        }
        acc.setTokenExpiresAt(expiresAt);
        acc.setCreatedAt(now);
        acc.setUpdatedAt(now);
        return accountRepository.saveAndFlush(acc);
    }

    private BrandKitEntity saveBrandKit(String id, UUID accountId) {
        Instant now = Instant.now();
        BrandKitEntity kit = new BrandKitEntity();
        kit.setId(id);
        kit.setTenantId(1L);
        kit.setInstagramAccountId(accountId);
        kit.setVersion(1);
        kit.setName(id);
        kit.setHandle("@" + id);
        kit.setInitials("BK");
        kit.setAccent("#00ADD8");
        kit.setSecondaryAccent("#8B5CF6");
        kit.setBgHex("#0B0F19");
        kit.setSurfaceHex("#1E293B");
        kit.setBgStyle("radial");
        kit.setFontPair("space-jetbrains");
        kit.setCtaFooter("");
        kit.setDefault(false);
        kit.setCreatedAt(now);
        kit.setUpdatedAt(now);
        return brandKitRepository.saveAndFlush(kit);
    }

    @Test
    void req05_singleImageLivePublishSendsImageUrlAndCaptionWithoutCarouselParams() throws Exception {
        InstagramProperties props = liveProps("111222", TOKEN_A);
        JobRepository repo = mock(JobRepository.class);
        List<String> snapshots = new ArrayList<>();
        when(repo.save(any(Job.class))).thenAnswer(inv -> {
            Job j = inv.getArgument(0);
            snapshots.add(j.getInstagramContainerId() + "|" + j.getInstagramMediaId());
            return j;
        });

        RestClient.Builder builder = RestClient.builder().baseUrl(BASE_URL);
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();

        server.expect(req -> {
                    String rawQuery = req.getURI().getRawQuery();
                    assertThat(rawQuery)
                            .contains("image_url=")
                            .contains("caption=")
                            .doesNotContain("is_carousel_item")
                            .doesNotContain("media_type=");
                })
                .andExpect(requestTo(containsString("/111222/media")))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"id\":\"single-container-1\"}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(containsString("/single-container-1?fields=status_code")))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"status_code\":\"FINISHED\"}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(containsString("/111222/media_publish?creation_id=single-container-1")))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"id\":\"single-media-1\"}", MediaType.APPLICATION_JSON));

        InstagramPublisherService publisher = buildPublisher(
                props, builder.build(), repo, new InstagramCredentialResolver(null, null, null, props));

        Job job = new Job("Go single", JobStatus.APPROVED);
        job.setId(UUID.randomUUID());
        job.setMediaFormat("SINGLE_IMAGE");
        job.setAspectRatio("4:5");
        job.setImageUrls(List.of(JPEG_URL));
        job.setCaption("Single post caption");
        job.setHashtags("golang,cli");

        publisher.publish(job);

        server.verify();
        assertThat(job.getInstagramContainerId()).isEqualTo("single-container-1");
        assertThat(job.getInstagramMediaId()).isEqualTo("single-media-1");
        assertThat(snapshots).containsExactly(
                "single-container-1|null",
                "single-container-1|single-media-1");
    }

    @Test
    void req05_storyLivePublishSendsMediaTypeStoriesOmittingCaptionAndStickers() throws Exception {
        InstagramProperties props = liveProps("333444", TOKEN_A);
        JobRepository repo = mock(JobRepository.class);
        List<String> snapshots = new ArrayList<>();
        when(repo.save(any(Job.class))).thenAnswer(inv -> {
            Job j = inv.getArgument(0);
            snapshots.add(j.getInstagramContainerId() + "|" + j.getInstagramMediaId());
            return j;
        });

        RestClient.Builder builder = RestClient.builder().baseUrl(BASE_URL);
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();

        server.expect(req -> {
                    String rawQuery = req.getURI().getRawQuery();
                    assertThat(rawQuery)
                            .contains("media_type=STORIES")
                            .contains("image_url=")
                            .doesNotContain("caption")
                            .doesNotContain("sticker")
                            .doesNotContain("is_carousel_item");
                })
                .andExpect(requestTo(containsString("/333444/media")))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"id\":\"story-container-1\"}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(containsString("/story-container-1?fields=status_code")))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"status_code\":\"FINISHED\"}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(containsString("/333444/media_publish?creation_id=story-container-1")))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"id\":\"story-media-1\"}", MediaType.APPLICATION_JSON));

        InstagramPublisherService publisher = buildPublisher(
                props, builder.build(), repo, new InstagramCredentialResolver(null, null, null, props));

        Job job = new Job("Go story", JobStatus.APPROVED);
        job.setId(UUID.randomUUID());
        job.setMediaFormat("STORY");
        job.setAspectRatio("9:16");
        job.setImageUrls(List.of("https://res.cloudinary.com/demo/image/upload/story.jpeg?v=2"));
        job.setCaption("Must NOT be sent for Stories!");
        job.setHashtags("golang,story");

        publisher.publish(job);

        server.verify();
        assertThat(job.getInstagramContainerId()).isEqualTo("story-container-1");
        assertThat(job.getInstagramMediaId()).isEqualTo("story-media-1");
        assertThat(snapshots).containsExactly(
                "story-container-1|null",
                "story-container-1|story-media-1");
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "https://res.cloudinary.com/demo/slide.png",
            "https://res.cloudinary.com/demo/slide.png?v=1",
            "https://res.cloudinary.com/demo/slide.webp",
            "https://res.cloudinary.com/demo/slide.gif",
            "http://res.cloudinary.com/demo/slide.jpg"
    })
    void req06_rejectsNonJpegOrNonHttpsUrlsPreFlight(String badUrl) throws Exception {
        InstagramProperties props = liveProps("111222", TOKEN_A);
        RestClient.Builder builder = RestClient.builder().baseUrl(BASE_URL);
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        InstagramPublisherService publisher = buildPublisher(
                props, builder.build(), mock(JobRepository.class), new InstagramCredentialResolver(null, null, null, props));

        Job job = new Job("Bad URL", JobStatus.APPROVED);
        job.setId(UUID.randomUUID());
        job.setMediaFormat("STORY");
        job.setImageUrls(List.of(badUrl));

        assertThatThrownBy(() -> publisher.publish(job))
                .isInstanceOf(IllegalArgumentException.class);
        server.verify();
    }

    @Test
    void req06_rejectsMultipleUrlsAndLogsDryRunSummaryWithZeroMetaCalls() throws Exception {
        InstagramProperties props = liveProps("", "");
        props.setDryRun(true);
        RestClient.Builder builder = RestClient.builder().baseUrl(BASE_URL);
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        InstagramPublisherService publisher = buildPublisher(
                props, builder.build(), mock(JobRepository.class), new InstagramCredentialResolver(null, null, null, props));

        Job twoUrls = new Job("Two URLs", JobStatus.APPROVED);
        twoUrls.setId(UUID.randomUUID());
        twoUrls.setMediaFormat("SINGLE_IMAGE");
        twoUrls.setImageUrls(List.of(JPEG_URL, JPEG_URL));
        assertThatThrownBy(() -> publisher.publish(twoUrls))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("exactly 1");

        Logger logger = (Logger) LoggerFactory.getLogger(InstagramPublisherService.class);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
        try {
            Job storyDry = new Job("Story dry", JobStatus.APPROVED);
            storyDry.setId(UUID.randomUUID());
            storyDry.setMediaFormat("STORY");
            storyDry.setAspectRatio("9:16");
            storyDry.setImageUrls(List.of("https://res.cloudinary.com/demo/image/upload/v1/extensionless_story"));

            publisher.publish(storyDry);

            server.verify();
            assertThat(appender.list).anyMatch(e ->
                    e.getFormattedMessage().contains("[DRY RUN]")
                            && e.getFormattedMessage().contains("format=STORY")
                            && e.getFormattedMessage().contains("aspectRatio=9:16")
                            && e.getFormattedMessage().contains("omitted (OQ-3)"));
        } finally {
            logger.detachAppender(appender);
            appender.stop();
        }
    }

    @Test
    void req07_linkedStoryWithBrokenCredentialsFailsClosedInDryRunAndLiveAndRedactsErrors() throws Exception {
        InstagramAccount disconnected = saveAccount("111", "@off_story", null,
                InstagramAccountStoredStatus.DISCONNECTED, null);
        InstagramAccount expired = saveAccount("222", "@exp_story", TOKEN_B,
                InstagramAccountStoredStatus.ACTIVE, Instant.now().minusSeconds(60));
        InstagramAccount active = saveAccount("333", "@live_story", TOKEN_A,
                InstagramAccountStoredStatus.ACTIVE, Instant.now().plusSeconds(36000));

        // Dry-run credential isolation
        InstagramProperties dryProps = liveProps("global-ig", "global-tok");
        dryProps.setDryRun(true);
        InstagramCredentialResolver resolver = new InstagramCredentialResolver(
                accountRepository, brandKitRepository, cryptoService, dryProps);
        RestClient.Builder dryBuilder = RestClient.builder().baseUrl(BASE_URL);
        MockRestServiceServer dryServer = MockRestServiceServer.bindTo(dryBuilder).build();
        InstagramPublisherService dryPublisher = buildPublisher(dryProps, dryBuilder.build(), jobRepository, resolver);
        JobEventService eventService = mock(JobEventService.class);
        PublisherScheduler dryScheduler = new PublisherScheduler(jobRepository, dryPublisher, eventService);

        Job offStory = new Job("off-story", JobStatus.APPROVED);
        offStory.setTenantId(1L);
        offStory.setMediaFormat("STORY");
        offStory.setAspectRatio("9:16");
        offStory.setInstagramAccountId(disconnected.getId());
        offStory.setImageUrls(List.of(JPEG_URL));
        offStory = jobRepository.saveAndFlush(offStory);

        Job expStory = new Job("exp-story", JobStatus.APPROVED);
        expStory.setTenantId(1L);
        expStory.setMediaFormat("STORY");
        expStory.setAspectRatio("9:16");
        expStory.setInstagramAccountId(expired.getId());
        expStory.setImageUrls(List.of(JPEG_URL));
        expStory = jobRepository.saveAndFlush(expStory);

        dryScheduler.publishJob(offStory, true);
        dryScheduler.publishJob(expStory, true);

        dryServer.verify();
        assertThat(jobRepository.findById(offStory.getId()).orElseThrow().getStatus()).isEqualTo(JobStatus.PUBLISH_FAILED);
        assertThat(jobRepository.findById(offStory.getId()).orElseThrow().getErrorMessage()).contains("@off_story");
        assertThat(jobRepository.findById(expStory.getId()).orElseThrow().getStatus()).isEqualTo(JobStatus.PUBLISH_FAILED);
        assertThat(jobRepository.findById(expStory.getId()).orElseThrow().getErrorMessage()).contains("@exp_story");
        verify(eventService).publish(eq(offStory.getId()), eq(JobStatus.PUBLISH_FAILED), contains("@off_story"));

        // Live persisted instagramMediaId short-circuits before credential resolution even on expired account
        InstagramProperties liveProps = liveProps("global-ig", "global-tok");
        RestClient.Builder liveBuilder = RestClient.builder().baseUrl(BASE_URL);
        MockRestServiceServer liveServer = MockRestServiceServer.bindTo(liveBuilder).build();
        InstagramPublisherService livePublisher = buildPublisher(
                liveProps, liveBuilder.build(), jobRepository,
                new InstagramCredentialResolver(accountRepository, brandKitRepository, cryptoService, liveProps));

        Job alreadyLive = new Job("already-live-story", JobStatus.APPROVED);
        alreadyLive.setTenantId(1L);
        alreadyLive.setMediaFormat("STORY");
        alreadyLive.setInstagramAccountId(expired.getId());
        alreadyLive.setImageUrls(List.of(JPEG_URL));
        alreadyLive.setInstagramMediaId("story-media-existing");
        livePublisher.publish(alreadyLive);
        liveServer.verify();

        // Live OAuth error redacts raw token
        liveServer.expect(requestTo(containsString("/333/media")))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withStatus(HttpStatus.BAD_REQUEST)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"error\":{\"message\":\"Bad https://x?access_token=" + TOKEN_A + "\",\"type\":\"OAuthException\",\"code\":190}}"));

        Job liveFail = new Job("live-fail-story", JobStatus.APPROVED);
        liveFail.setTenantId(1L);
        liveFail.setMediaFormat("STORY");
        liveFail.setInstagramAccountId(active.getId());
        liveFail.setImageUrls(List.of(JPEG_URL));

        Logger pubLogger = (Logger) LoggerFactory.getLogger(InstagramPublisherService.class);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        pubLogger.addAppender(appender);
        try {
            assertThatThrownBy(() -> livePublisher.publish(liveFail))
                    .isInstanceOf(HttpClientErrorException.BadRequest.class);
            liveServer.verify();
            assertThat(appender.list).anyMatch(e ->
                    e.getLevel() == Level.WARN
                            && e.getFormattedMessage().contains("@live_story")
                            && e.getFormattedMessage().contains("access_token=[REDACTED]"));
            assertThat(appender.list).noneMatch(e -> e.getFormattedMessage().contains(TOKEN_A));
        } finally {
            pubLogger.detachAppender(appender);
            appender.stop();
        }
    }

    @Test
    void req08_repurposeEndpointCreatesLinkedStoryAndSingleImageAndHandlesDynamicDecks() throws Exception {
        InstagramAccount accA = saveAccount("111", "@acct_a", TOKEN_A,
                InstagramAccountStoredStatus.ACTIVE, Instant.now().plusSeconds(36000));
        InstagramAccount accB = saveAccount("222", "@acct_b", TOKEN_B,
                InstagramAccountStoredStatus.ACTIVE, Instant.now().plusSeconds(36000));
        BrandKitEntity kitA = saveBrandKit("kit-a", accA.getId());

        Job sourceLegacy = new Job("spf13/cobra", JobStatus.COMPLETED);
        sourceLegacy.setTenantId(1L);
        sourceLegacy.setBrandKitId(kitA.getId());
        sourceLegacy.setInstagramAccountId(accA.getId());
        sourceLegacy.setPillar("Go Bites");
        sourceLegacy.setTone("educational");
        sourceLegacy.setCaption("Original carousel caption");
        sourceLegacy.setHashtags("golang,cli");
        sourceLegacy.setCarouselJson(LEGACY_FIVE_SLIDE_JSON);
        sourceLegacy = jobRepository.saveAndFlush(sourceLegacy);

        Job sourceDynamic = new Job("Go Contexts", JobStatus.APPROVED);
        sourceDynamic.setTenantId(1L);
        sourceDynamic.setInstagramAccountId(accA.getId());
        sourceDynamic.setCarouselJson(DYNAMIC_SLIDES_JSON);
        sourceDynamic = jobRepository.saveAndFlush(sourceDynamic);

        RenderingService renderingService = mock(RenderingService.class);
        when(renderingService.renderSingleFrameWithArtifacts(any(), any(), any(), any(), any(), any()))
                .thenReturn(new RenderingService.RenderArtifacts(List.of(JPEG_URL), null, 100, "ok"));

        InstagramProperties props = liveProps("global", "global");
        props.setDryRun(true);
        GenerationService genService = new GenerationService(
                mock(ChatModel.class),
                renderingService,
                mock(StorageService.class),
                jobRepository,
                mock(GitHubMetadataService.class),
                mock(JobEventService.class),
                mock(CodeValidationService.class),
                mock(NotificationService.class),
                mock(PublisherScheduler.class),
                brandKitRepository,
                accountRepository);
        MockMvc mvc = MockMvcBuilders.standaloneSetup(
                        new GenerationController(genService, mock(JobEventService.class), props))
                .setControllerAdvice(new GenerationControllerAdvice())
                .build();

        // Happy STORY (default slideIndex=1, default aspectRatio=9:16, inherits kit/account, strips caption/hashtags)
        mvc.perform(post("/api/v1/carousels/{jobId}/repurpose", sourceLegacy.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "targetFormat": "STORY" }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.sourceJobId").value(sourceLegacy.getId().toString()))
                .andExpect(jsonPath("$.tenantId").value(1))
                .andExpect(jsonPath("$.mediaFormat").value("STORY"))
                .andExpect(jsonPath("$.aspectRatio").value("9:16"))
                .andExpect(jsonPath("$.brandKitId").value(kitA.getId()))
                .andExpect(jsonPath("$.instagramAccountId").value(accA.getId().toString()))
                .andExpect(jsonPath("$.caption").value(nullValue()))
                .andExpect(jsonPath("$.hashtags").value(nullValue()))
                .andExpect(jsonPath("$.imageUrls[0]").value(JPEG_URL));

        // Happy SINGLE_IMAGE (slideIndex=3, aspectRatio=1:1, override instagramAccountId without brandKitId)
        mvc.perform(post("/api/v1/carousels/{jobId}/repurpose", sourceLegacy.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "targetFormat": "SINGLE_IMAGE",
                                  "aspectRatio": "1:1",
                                  "slideIndex": 3,
                                  "instagramAccountId": "%s"
                                }
                                """.formatted(accB.getId())))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.sourceJobId").value(sourceLegacy.getId().toString()))
                .andExpect(jsonPath("$.mediaFormat").value("SINGLE_IMAGE"))
                .andExpect(jsonPath("$.aspectRatio").value("1:1"))
                .andExpect(jsonPath("$.brandKitId").value(nullValue()))
                .andExpect(jsonPath("$.instagramAccountId").value(accB.getId().toString()))
                .andExpect(jsonPath("$.caption").value("Original carousel caption"))
                .andExpect(jsonPath("$.hashtags").value("golang,cli"));

        ArgumentCaptor<CarouselData> dataCaptor = ArgumentCaptor.forClass(CarouselData.class);
        verify(renderingService).renderSingleFrameWithArtifacts(
                dataCaptor.capture(), any(), eq("Go Bites"), eq("educational"),
                eq(MediaFormat.SINGLE_IMAGE), eq("1:1"));
        CarouselData slide3Payload = dataCaptor.getValue();
        assertThat(slide3Payload.slide3()).isNotNull();
        assertThat(slide3Payload.slide1()).isNull();
        assertThat(slide3Payload.slide2()).isNull();

        // Happy dynamic slides[] deck (slideIndex=2 selects DIAGRAM slide)
        String dynamicResp = mvc.perform(post("/api/v1/carousels/{jobId}/repurpose", sourceDynamic.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "targetFormat": "SINGLE_IMAGE", "slideIndex": 2 }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.sourceJobId").value(sourceDynamic.getId().toString()))
                .andExpect(jsonPath("$.aspectRatio").value("4:5"))
                .andReturn().getResponse().getContentAsString();
        String derivedJson = objectMapper.readTree(dynamicResp).get("carouselJson").asText();
        assertThat(derivedJson).contains("DIAGRAM").doesNotContain("PAIN_CURE");
    }

    @Test
    void req08_repurposeRejectsInvalidRequestsWithoutInsertingRows() throws Exception {
        InstagramAccount accA = saveAccount("111", "@acct_a", TOKEN_A,
                InstagramAccountStoredStatus.ACTIVE, Instant.now().plusSeconds(36000));
        InstagramAccount accB = saveAccount("222", "@acct_b", TOKEN_B,
                InstagramAccountStoredStatus.ACTIVE, Instant.now().plusSeconds(36000));
        BrandKitEntity kitA = saveBrandKit("kit-a", accA.getId());

        Job sourceValid = new Job("spf13/cobra", JobStatus.COMPLETED);
        sourceValid.setTenantId(1L);
        sourceValid.setCarouselJson(LEGACY_FIVE_SLIDE_JSON);
        sourceValid = jobRepository.saveAndFlush(sourceValid);

        Job sourceNoJson = new Job("no-json", JobStatus.COMPLETED);
        sourceNoJson.setTenantId(1L);
        sourceNoJson = jobRepository.saveAndFlush(sourceNoJson);

        RenderingService renderingService = mock(RenderingService.class);
        InstagramProperties props = liveProps("global", "global");
        props.setDryRun(true);
        GenerationService genService = new GenerationService(
                mock(ChatModel.class),
                renderingService,
                mock(StorageService.class),
                jobRepository,
                mock(GitHubMetadataService.class),
                mock(JobEventService.class),
                mock(CodeValidationService.class),
                mock(NotificationService.class),
                mock(PublisherScheduler.class),
                brandKitRepository,
                accountRepository);
        MockMvc mvc = MockMvcBuilders.standaloneSetup(
                        new GenerationController(genService, mock(JobEventService.class), props))
                .setControllerAdvice(new GenerationControllerAdvice())
                .build();

        long countBefore = jobRepository.count();

        // Missing source job -> 404
        mvc.perform(post("/api/v1/carousels/{jobId}/repurpose", UUID.randomUUID())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetFormat\":\"STORY\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").isNotEmpty());

        // Missing carouselJson -> 400
        mvc.perform(post("/api/v1/carousels/{jobId}/repurpose", sourceNoJson.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetFormat\":\"STORY\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("carousel JSON")));

        // REEL & unknown targetFormat -> 400 naming targetFormat & SINGLE_IMAGE, STORY
        mvc.perform(post("/api/v1/carousels/{jobId}/repurpose", sourceValid.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetFormat\":\"REEL\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("targetFormat")))
                .andExpect(jsonPath("$.error", containsString("SINGLE_IMAGE, STORY")));

        mvc.perform(post("/api/v1/carousels/{jobId}/repurpose", sourceValid.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetFormat\":\"FOO\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("targetFormat")))
                .andExpect(jsonPath("$.error", containsString("SINGLE_IMAGE, STORY")));

        // Cross-tenant source job -> 404 without inserting rows
        Job otherTenantSource = new Job("other-tenant", JobStatus.COMPLETED);
        otherTenantSource.setTenantId(99L);
        otherTenantSource.setCarouselJson(LEGACY_FIVE_SLIDE_JSON);
        otherTenantSource = jobRepository.saveAndFlush(otherTenantSource);
        mvc.perform(post("/api/v1/carousels/{jobId}/repurpose", otherTenantSource.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetFormat\":\"STORY\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").isNotEmpty());
        countBefore += 1;

        // NULL-tenant source job -> 404 without inserting rows
        Job nullTenantSource = new Job("null-tenant", JobStatus.COMPLETED);
        nullTenantSource.setTenantId(null);
        nullTenantSource.setCarouselJson(LEGACY_FIVE_SLIDE_JSON);
        nullTenantSource = jobRepository.saveAndFlush(nullTenantSource);
        mvc.perform(post("/api/v1/carousels/{jobId}/repurpose", nullTenantSource.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetFormat\":\"STORY\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").isNotEmpty());
        countBefore += 1;

        // Non-CAROUSEL source jobs (STORY / SINGLE_IMAGE) -> 400 without inserting rows
        Job storySource = new Job("story-source", JobStatus.COMPLETED);
        storySource.setTenantId(1L);
        storySource.setMediaFormat(MediaFormat.STORY.name());
        storySource.setCarouselJson(LEGACY_FIVE_SLIDE_JSON);
        storySource = jobRepository.saveAndFlush(storySource);
        mvc.perform(post("/api/v1/carousels/{jobId}/repurpose", storySource.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetFormat\":\"SINGLE_IMAGE\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("CAROUSEL")));
        countBefore += 1;

        // Account-filtered GET /api/v1/carousels enforces tenantId (recent + date range)
        Job tenant1Job = new Job("tenant1-acct-a", JobStatus.COMPLETED);
        tenant1Job.setTenantId(1L);
        tenant1Job.setInstagramAccountId(accA.getId());
        tenant1Job = jobRepository.saveAndFlush(tenant1Job);
        Job tenant99Job = new Job("tenant99-acct-a", JobStatus.COMPLETED);
        tenant99Job.setTenantId(99L);
        tenant99Job.setInstagramAccountId(accA.getId());
        tenant99Job = jobRepository.saveAndFlush(tenant99Job);
        countBefore += 2;

        String recentListJson = mvc.perform(get("/api/v1/carousels")
                        .param("instagramAccountId", accA.getId().toString()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(recentListJson).contains(tenant1Job.getId().toString())
                .doesNotContain(tenant99Job.getId().toString());

        String rangedListJson = mvc.perform(get("/api/v1/carousels")
                        .param("instagramAccountId", accA.getId().toString())
                        .param("from", "2020-01-01")
                        .param("to", "2099-01-01"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(rangedListJson).contains(tenant1Job.getId().toString())
                .doesNotContain(tenant99Job.getId().toString());

        // CAROUSEL target -> 400
        mvc.perform(post("/api/v1/carousels/{jobId}/repurpose", sourceValid.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetFormat\":\"CAROUSEL\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("SINGLE_IMAGE, STORY")));

        // Out-of-range slideIndex -> 400
        mvc.perform(post("/api/v1/carousels/{jobId}/repurpose", sourceValid.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetFormat\":\"STORY\",\"slideIndex\":6}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("out of range")));

        mvc.perform(post("/api/v1/carousels/{jobId}/repurpose", sourceValid.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetFormat\":\"STORY\",\"slideIndex\":0}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("out of range")));

        // Invalid aspect combo -> 400
        mvc.perform(post("/api/v1/carousels/{jobId}/repurpose", sourceValid.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetFormat\":\"STORY\",\"aspectRatio\":\"1:1\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("9:16")));

        // Mismatched brandKitId + instagramAccountId -> 400
        mvc.perform(post("/api/v1/carousels/{jobId}/repurpose", sourceValid.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "targetFormat": "STORY",
                                  "brandKitId": "%s",
                                  "instagramAccountId": "%s"
                                }
                                """.formatted(kitA.getId(), accB.getId())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("does not match")));

        // Invalid scheduledAt with offset -> 400
        mvc.perform(post("/api/v1/carousels/{jobId}/repurpose", sourceValid.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetFormat\":\"STORY\",\"scheduledAt\":\"2026-12-28T09:00:00Z\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("scheduledAt")));

        assertThat(jobRepository.count()).isEqualTo(countBefore);
        verify(renderingService, never()).renderSingleFrameWithArtifacts(any(), any(), any(), any(), any(), any());
    }
}
