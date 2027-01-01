package com.instaworkflow.api;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.instaworkflow.api.config.InstagramProperties;
import com.instaworkflow.api.entity.BrandKitEntity;
import com.instaworkflow.api.entity.InstagramAccount;
import com.instaworkflow.api.entity.InstagramAccountStoredStatus;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.entity.PostInsight;
import com.instaworkflow.api.repository.BrandKitRepository;
import com.instaworkflow.api.repository.InstagramAccountRepository;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.repository.PostInsightRepository;
import com.instaworkflow.api.service.AccountCredentialException;
import com.instaworkflow.api.service.AnalyticsService;
import com.instaworkflow.api.service.InstagramCredentialResolver;
import com.instaworkflow.api.service.InstagramPublisherService;
import com.instaworkflow.api.service.InstagramTokenCryptoService;
import com.instaworkflow.api.service.JobEventService;
import com.instaworkflow.api.service.PublisherScheduler;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.lang.reflect.Constructor;
import java.time.Instant;
import java.util.List;
import java.util.Random;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.is;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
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
class MultiAccountPublishingIsolationTests {

    private static final String BASE_URL = "https://graph.facebook.com/v25.0";
    private static final String TOKEN_A = "EAAG-SECRET-ACCOUNT-A-99999";
    private static final String TOKEN_B = "EAAG-SECRET-ACCOUNT-B-88888";

    @Autowired
    private WebApplicationContext wac;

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

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        postInsightRepository.deleteAll();
        jobRepository.deleteAll();
        brandKitRepository.deleteAll();
        accountRepository.deleteAll();
        mockMvc = MockMvcBuilders.webAppContextSetup(wac).build();
    }

    private InstagramAccount saveAccount(
            String igUserId,
            String handle,
            String plaintextToken,
            InstagramAccountStoredStatus storedStatus,
            Instant expiresAt) {
        UUID id = UUID.randomUUID();
        Instant now = Instant.now();
        InstagramAccount acc = new InstagramAccount();
        acc.setId(id);
        acc.setTenantId(1L);
        acc.setIgUserId(igUserId);
        acc.setHandle(handle);
        acc.setStatus(storedStatus);
        if (plaintextToken != null) {
            acc.setEncryptedAccessToken(cryptoService.encrypt(plaintextToken, 1L, id));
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

    private Job saveApprovedJob(String topic, String brandKitId, UUID accountId) {
        Job job = new Job(topic, JobStatus.APPROVED);
        job.setTenantId(1L);
        job.setBrandKitId(brandKitId);
        job.setInstagramAccountId(accountId);
        job.setImageUrls(List.of("https://res.cloudinary.com/demo/slide1.png"));
        job.setCaption("Caption for " + topic);
        return jobRepository.saveAndFlush(job);
    }

    private InstagramPublisherService buildPublisher(
            InstagramProperties props,
            RestClient restClient,
            InstagramCredentialResolver resolver) throws Exception {
        Constructor<InstagramPublisherService> ctor = InstagramPublisherService.class.getDeclaredConstructor(
                InstagramProperties.class,
                RestClient.class,
                JobRepository.class,
                InstagramCredentialResolver.class);
        ctor.setAccessible(true);
        return ctor.newInstance(props, restClient, jobRepository, resolver);
    }

    @Test
    void req08_accountCredentialExceptionIsNotIllegalStateException() {
        AccountCredentialException ex = new AccountCredentialException("Bad access_token=" + TOKEN_A);
        assertThat(ex)
                .isInstanceOf(RuntimeException.class)
                .isNotInstanceOf(IllegalStateException.class);
        assertThat(ex.getMessage())
                .doesNotContain(TOKEN_A)
                .contains("access_token=[REDACTED]");
    }

    @Test
    void req08And09_dryRunSucceedsForActiveAccountAndMarksBrokenLinkedAccountsPublishFailed() throws Exception {
        InstagramAccount active = saveAccount("111", "@active_go", TOKEN_A,
                InstagramAccountStoredStatus.ACTIVE, Instant.now().plusSeconds(36000));
        InstagramAccount expired = saveAccount("222", "@expired_rust", TOKEN_B,
                InstagramAccountStoredStatus.ACTIVE, Instant.now().minusSeconds(60));
        InstagramAccount disconnected = saveAccount("333", "@off_ai", null,
                InstagramAccountStoredStatus.DISCONNECTED, null);
        BrandKitEntity unlinkedKit = saveBrandKit("kit-unlinked", null);

        InstagramProperties props = new InstagramProperties();
        props.setApiUrl(BASE_URL);
        props.setDryRun(true);
        props.getAccount().setId("global-ig");
        props.getAccess().setToken("global-token");

        RestClient.Builder builder = RestClient.builder().baseUrl(BASE_URL);
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();

        InstagramCredentialResolver resolver = new InstagramCredentialResolver(
                accountRepository, brandKitRepository, cryptoService, props);
        InstagramPublisherService publisher = buildPublisher(props, builder.build(), resolver);
        JobEventService eventService = mock(JobEventService.class);
        PublisherScheduler scheduler = new PublisherScheduler(jobRepository, publisher, eventService);

        Job jobActive = saveApprovedJob("active-dry", null, active.getId());
        Job jobExpired = saveApprovedJob("expired-dry", null, expired.getId());
        Job jobDisconnected = saveApprovedJob("disconnected-dry", null, disconnected.getId());
        Job jobUnlinkedKit = saveApprovedJob("unlinked-kit-dry", unlinkedKit.getId(), null);

        scheduler.publishJob(jobActive, true);
        scheduler.publishJob(jobExpired, true);
        scheduler.publishJob(jobDisconnected, true);
        scheduler.publishJob(jobUnlinkedKit, true);

        server.verify();
        assertThat(jobRepository.findById(jobActive.getId()).orElseThrow().getStatus()).isEqualTo(JobStatus.APPROVED);
        assertThat(jobRepository.findById(jobExpired.getId()).orElseThrow().getStatus()).isEqualTo(JobStatus.PUBLISH_FAILED);
        assertThat(jobRepository.findById(jobExpired.getId()).orElseThrow().getErrorMessage()).contains("@expired_rust");
        assertThat(jobRepository.findById(jobDisconnected.getId()).orElseThrow().getStatus()).isEqualTo(JobStatus.PUBLISH_FAILED);
        assertThat(jobRepository.findById(jobDisconnected.getId()).orElseThrow().getErrorMessage()).contains("@off_ai");
        assertThat(jobRepository.findById(jobUnlinkedKit.getId()).orElseThrow().getStatus()).isEqualTo(JobStatus.PUBLISH_FAILED);
        assertThat(jobRepository.findById(jobUnlinkedKit.getId()).orElseThrow().getErrorMessage()).contains("not linked");

        verify(eventService).publish(eq(jobExpired.getId()), eq(JobStatus.PUBLISH_FAILED), contains("@expired_rust"));
    }

    @Test
    void req08_missingEncryptionKeyFailsLinkedJobClosedEvenInDryRunWithoutGlobalFallback() throws Exception {
        InstagramAccount active = saveAccount("111", "@keyless_fail", TOKEN_A,
                InstagramAccountStoredStatus.ACTIVE, Instant.now().plusSeconds(36000));

        InstagramProperties props = new InstagramProperties();
        props.setApiUrl(BASE_URL);
        props.setDryRun(true);
        props.getAccount().setId("global-ig");
        props.getAccess().setToken("global-token");

        InstagramTokenCryptoService missingKeyCrypto = new InstagramTokenCryptoService("", "1");
        InstagramCredentialResolver resolver = new InstagramCredentialResolver(
                accountRepository, brandKitRepository, missingKeyCrypto, props);
        InstagramPublisherService publisher = buildPublisher(
                props, RestClient.builder().baseUrl(BASE_URL).build(), resolver);
        PublisherScheduler scheduler = new PublisherScheduler(jobRepository, publisher, mock(JobEventService.class));

        Job job = saveApprovedJob("missing-key-job", null, active.getId());
        scheduler.publishJob(job, true);

        Job reloaded = jobRepository.findById(job.getId()).orElseThrow();
        assertThat(reloaded.getStatus()).isEqualTo(JobStatus.PUBLISH_FAILED);
        assertThat(reloaded.getErrorMessage()).contains("INSTAGRAM_TOKEN_ENCRYPTION_KEY");
        assertThat(reloaded.getErrorMessage()).doesNotContain(TOKEN_A);
    }

    @Test
    void req09_livePublishRoutesStrictlyToAccountCredentialsAndRedactsTokenExpiryWarning() throws Exception {
        InstagramAccount accA = saveAccount("111001", "@alpha_dev", TOKEN_A,
                InstagramAccountStoredStatus.ACTIVE, Instant.now().plusSeconds(36000));
        InstagramAccount accB = saveAccount("222002", "@beta_ops", TOKEN_B,
                InstagramAccountStoredStatus.ACTIVE, Instant.now().plusSeconds(36000));

        InstagramProperties props = new InstagramProperties();
        props.setApiUrl(BASE_URL);
        props.setDryRun(false);
        props.setPollMaxAttempts(2);
        props.setPollIntervalMs(0L);
        props.getAccount().setId("global-should-not-be-used");
        props.getAccess().setToken("global-secret-unused");

        RestClient.Builder builder = RestClient.builder().baseUrl(BASE_URL);
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();

        // Account A publishes successfully with TOKEN_A and igUserId 111001
        server.expect(requestTo(org.hamcrest.Matchers.allOf(
                        containsString("/111001/media"),
                        containsString("access_token=" + TOKEN_A))))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"id\":\"item-a1\"}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(containsString("/item-a1?fields=status_code&access_token=" + TOKEN_A)))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"status_code\":\"FINISHED\"}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(org.hamcrest.Matchers.allOf(
                        containsString("/111001/media?media_type=CAROUSEL"),
                        containsString("access_token=" + TOKEN_A))))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"id\":\"carousel-a\"}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(containsString("/carousel-a?fields=status_code&access_token=" + TOKEN_A)))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"status_code\":\"FINISHED\"}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(containsString("/111001/media_publish?creation_id=carousel-a&access_token=" + TOKEN_A)))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"id\":\"media-a\"}", MediaType.APPLICATION_JSON));

        // Account B hits OAuth 400 echoing raw access_token in body
        server.expect(requestTo(org.hamcrest.Matchers.allOf(
                        containsString("/222002/media"),
                        containsString("access_token=" + TOKEN_B))))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withStatus(HttpStatus.BAD_REQUEST)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"error\":{\"message\":\"Bad URL https://graph.facebook.com/x?access_token=" + TOKEN_B + "\",\"type\":\"OAuthException\",\"code\":190}}"));

        InstagramCredentialResolver resolver = new InstagramCredentialResolver(
                accountRepository, brandKitRepository, cryptoService, props);
        InstagramPublisherService publisher = buildPublisher(props, builder.build(), resolver);

        Logger pubLogger = (Logger) LoggerFactory.getLogger(InstagramPublisherService.class);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        pubLogger.addAppender(appender);

        try {
            Job jobA = saveApprovedJob("job-alpha", null, accA.getId());
            Job jobB = saveApprovedJob("job-beta", null, accB.getId());

            publisher.publishCarousel(jobA);
            assertThat(jobA.getInstagramMediaId()).isEqualTo("media-a");

            assertThatThrownBy(() -> publisher.publishCarousel(jobB))
                    .isInstanceOf(HttpClientErrorException.BadRequest.class);

            server.verify();

            assertThat(appender.list)
                    .anyMatch(e -> e.getLevel() == Level.WARN
                            && e.getFormattedMessage().contains("@beta_ops")
                            && !e.getFormattedMessage().contains("INSTAGRAM_ACCESS_TOKEN")
                            && e.getFormattedMessage().contains("access_token=[REDACTED]"));
            assertThat(appender.list)
                    .noneMatch(e -> e.getFormattedMessage().contains(TOKEN_A)
                            || e.getFormattedMessage().contains(TOKEN_B));
        } finally {
            pubLogger.detachAppender(appender);
            appender.stop();
        }
    }

    @Test
    void req09_jobEventServiceRedactsTokensInSsePayload() {
        JobEventService eventService = new JobEventService();
        UUID jobId = UUID.randomUUID();
        StringBuilder captured = new StringBuilder();
        org.springframework.web.servlet.mvc.method.annotation.SseEmitter spyEmitter =
                new org.springframework.web.servlet.mvc.method.annotation.SseEmitter(0L) {
                    @Override
                    public void send(SseEventBuilder builder) {
                        builder.build().forEach(part -> captured.append(part.getData()));
                    }
                };

        @SuppressWarnings("unchecked")
        java.util.concurrent.ConcurrentHashMap<UUID, List<SseEmitter>> emitters =
                (java.util.concurrent.ConcurrentHashMap<UUID, List<SseEmitter>>)
                        ReflectionTestUtils.getField(eventService, "emitters");
        assertThat(emitters).isNotNull();
        emitters.put(jobId, new java.util.concurrent.CopyOnWriteArrayList<>(List.of(spyEmitter)));

        eventService.publish(jobId, JobStatus.PUBLISH_FAILED, "Meta error https://x?access_token=" + TOKEN_A);

        String payload = captured.toString();
        assertThat(payload)
                .contains("access_token=[REDACTED]")
                .doesNotContain(TOKEN_A);
    }

    @Test
    void req04_livePublishWithPersistedMediaIdShortCircuitsBeforeCredentialResolution() throws Exception {
        InstagramAccount expired = saveAccount("222", "@expired_already_live", TOKEN_B,
                InstagramAccountStoredStatus.ACTIVE, Instant.now().minusSeconds(60));

        InstagramProperties props = new InstagramProperties();
        props.setApiUrl(BASE_URL);
        props.setDryRun(false);

        RestClient.Builder builder = RestClient.builder().baseUrl(BASE_URL);
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();

        InstagramCredentialResolver resolver = new InstagramCredentialResolver(
                accountRepository, brandKitRepository, cryptoService, props);
        InstagramPublisherService publisher = buildPublisher(props, builder.build(), resolver);

        Job job = saveApprovedJob("already-published-job", null, expired.getId());
        job.setInstagramMediaId("media-already-live");

        publisher.publishCarousel(job);

        server.verify();
        assertThat(job.getInstagramMediaId()).isEqualTo("media-already-live");
    }

    @Test
    void req10_collectInsightsIsolatesAccountsRedactsWarningsAndDoesNotAbortLoop() {
        InstagramAccount accA = saveAccount("111001", "@alpha_dev", TOKEN_A,
                InstagramAccountStoredStatus.ACTIVE, Instant.now().plusSeconds(36000));
        InstagramAccount accB = saveAccount("222002", "@expired_beta", TOKEN_B,
                InstagramAccountStoredStatus.ACTIVE, Instant.now().minusSeconds(60));

        Job jobA = saveApprovedJob("pub-a", null, accA.getId());
        jobA.setStatus(JobStatus.PUBLISHED);
        jobA.setInstagramMediaId("media-a");
        jobA.setPillar("Go Bites");
        jobA.setTone("educational");
        jobRepository.saveAndFlush(jobA);

        Job jobB = saveApprovedJob("pub-b", null, accB.getId());
        jobB.setStatus(JobStatus.PUBLISHED);
        jobB.setInstagramMediaId("media-b");
        jobB.setPillar("Rust Systems");
        jobB.setTone("deep-dive");
        jobRepository.saveAndFlush(jobB);

        InstagramProperties props = new InstagramProperties();
        props.setApiUrl(BASE_URL);
        // Blank global env credentials must NOT prevent DB-backed accounts from collecting insights
        props.getAccess().setToken("");

        RestClient.Builder builder = RestClient.builder().baseUrl(BASE_URL);
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();

        server.expect(requestTo(org.hamcrest.Matchers.allOf(
                        containsString("/media-a/insights"),
                        containsString("metric=views,reach,saved,shares"),
                        org.hamcrest.Matchers.not(containsString("impressions")),
                        containsString("access_token=" + TOKEN_A))))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("""
                        {
                          "data": [
                            {"name": "views", "values": [{"value": 500}]},
                            {"name": "reach", "values": [{"value": 250}]},
                            {"name": "saved", "values": [{"value": 20}]},
                            {"name": "shares", "values": [{"value": 10}]}
                          ]
                        }
                        """, MediaType.APPLICATION_JSON));
        server.expect(requestTo(org.hamcrest.Matchers.allOf(
                        containsString("/media-a?"),
                        containsString("fields=like_count,comments_count"),
                        containsString("access_token=" + TOKEN_A))))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("""
                        {"like_count": 12, "comments_count": 3}
                        """, MediaType.APPLICATION_JSON));

        InstagramCredentialResolver resolver = new InstagramCredentialResolver(
                accountRepository, brandKitRepository, cryptoService, props);
        AnalyticsService analyticsService = new AnalyticsService(
                jobRepository, postInsightRepository, resolver, builder.build(), true);

        Logger analyticsLogger = (Logger) LoggerFactory.getLogger(AnalyticsService.class);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        analyticsLogger.addAppender(appender);

        try {
            analyticsService.collectInsightsForPublishedJobs();
            server.verify();

            List<PostInsight> saved = postInsightRepository.findAll();
            assertThat(saved).hasSize(1);
            assertThat(saved.get(0).getInstagramAccountId()).isEqualTo(accA.getId());
            assertThat(saved.get(0).getJobId()).isEqualTo(jobA.getId());
            assertThat(saved.get(0).getImpressions()).isEqualTo(500);
            assertThat(saved.get(0).getSaved()).isEqualTo(20);

            assertThat(appender.list)
                    .anyMatch(e -> e.getLevel() == Level.WARN && e.getFormattedMessage().contains("@expired_beta"))
                    .noneMatch(e -> e.getFormattedMessage().contains(TOKEN_A)
                            || e.getFormattedMessage().contains(TOKEN_B)
                            || e.getFormattedMessage().contains("INSTAGRAM_ACCESS_TOKEN"));
        } finally {
            analyticsLogger.detachAppender(appender);
            appender.stop();
        }
    }

    @Test
    void req10_postInsightDtoCopiesAccountRejectsMismatchAndScopesSummaryAndRecommendation() throws Exception {
        InstagramAccount accA = saveAccount("111", "@acct_a", TOKEN_A,
                InstagramAccountStoredStatus.ACTIVE, Instant.now().plusSeconds(36000));
        InstagramAccount accB = saveAccount("222", "@acct_b", TOKEN_B,
                InstagramAccountStoredStatus.ACTIVE, Instant.now().plusSeconds(36000));

        Job jobA = saveApprovedJob("insight-job-a", null, accA.getId());

        // Omit instagramAccountId -> copied from jobA
        mockMvc.perform(post("/api/v1/analytics/insights")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "jobId": "%s",
                                  "pillar": "Go Bites",
                                  "tone": "educational",
                                  "reach": 100,
                                  "saved": 10,
                                  "shares": 5,
                                  "likes": 20,
                                  "comments": 5
                                }
                                """.formatted(jobA.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.instagramAccountId").value(accA.getId().toString()));

        // Explicit account B for jobA -> 400
        mockMvc.perform(post("/api/v1/analytics/insights")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "jobId": "%s",
                                  "instagramAccountId": "%s",
                                  "pillar": "Go Bites",
                                  "reach": 100
                                }
                                """.formatted(jobA.getId(), accB.getId())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("does not match")));

        // Negative metric -> 400
        mockMvc.perform(post("/api/v1/analytics/insights")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "pillar": "Go Bites",
                                  "reach": -1
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("reach")));

        // Account B has a high-scoring Rust Systems insight
        mockMvc.perform(post("/api/v1/analytics/insights")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "instagramAccountId": "%s",
                                  "pillar": "Rust Systems",
                                  "tone": "deep-dive",
                                  "reach": 100,
                                  "saved": 40,
                                  "shares": 20,
                                  "likes": 50,
                                  "comments": 10
                                }
                                """.formatted(accB.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.instagramAccountId").value(accB.getId().toString()));

        // Force exploit branch (random.nextDouble() = 0.99 > 0.20) on Spring bean for deterministic assertion
        AnalyticsService bean = wac.getBean(AnalyticsService.class);
        Object originalRandom = ReflectionTestUtils.getField(bean, "random");
        ReflectionTestUtils.setField(bean, "random", new Random() {
            @Override
            public double nextDouble() {
                return 0.99;
            }
        });
        try {
            mockMvc.perform(get("/api/v1/analytics/summary")
                            .param("instagramAccountId", accA.getId().toString()))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.totalSamples", is(1)))
                    .andExpect(jsonPath("$.avgEngagementByPillar['Go Bites']").exists())
                    .andExpect(jsonPath("$.avgEngagementByPillar['Rust Systems']").doesNotExist())
                    .andExpect(jsonPath("$.recommendedPillar").value("Go Bites"));

            mockMvc.perform(get("/api/v1/analytics/summary")
                            .param("instagramAccountId", accB.getId().toString()))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.totalSamples", is(1)))
                    .andExpect(jsonPath("$.avgEngagementByPillar['Rust Systems']").exists())
                    .andExpect(jsonPath("$.avgEngagementByPillar['Go Bites']").doesNotExist())
                    .andExpect(jsonPath("$.recommendedPillar").value("Rust Systems"));

            // Existing unscoped recommended-pillar endpoint still works
            mockMvc.perform(get("/api/v1/analytics/recommended-pillar")
                            .param("candidates", "Go Bites", "Rust Systems"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.recommendedPillar").value("Rust Systems"));
        } finally {
            ReflectionTestUtils.setField(bean, "random", originalRandom);
        }

        // Malformed UUID -> 400
        mockMvc.perform(get("/api/v1/analytics/summary")
                        .param("instagramAccountId", "not-a-uuid"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("instagramAccountId")));
    }
}
