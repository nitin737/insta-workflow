package com.instaworkflow.api;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.instaworkflow.api.config.InstagramProperties;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.service.InstagramPublisherService;
import com.instaworkflow.api.service.JobEventService;
import com.instaworkflow.api.service.PublisherScheduler;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.slf4j.LoggerFactory;
import io.github.resilience4j.common.retry.configuration.CommonRetryConfigurationProperties;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.MapConfigurationPropertySource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.RestClient;

import java.io.InputStream;
import java.lang.reflect.Constructor;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Properties;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

@SpringBootTest
class InstagramPublisherServiceTests {

    private static final String BASE_URL = "https://graph.facebook.com/v25.0";
    private static final String ACCOUNT_ID = "123456789";
    private static final String ACCESS_TOKEN = "test-access-token";

    @Autowired
    private InstagramProperties springInstagramProperties;

    private InstagramProperties props;
    private JobRepository jobRepository;
    private MockRestServiceServer server;
    private InstagramPublisherService service;

    @BeforeEach
    void setUp() throws Exception {
        props = new InstagramProperties();
        props.setApiUrl(BASE_URL);
        props.setDryRun(false);
        props.setPollMaxAttempts(3);
        props.setPollIntervalMs(0L);
        props.getAccount().setId(ACCOUNT_ID);
        props.getAccess().setToken(ACCESS_TOKEN);

        jobRepository = mock(JobRepository.class);
        when(jobRepository.save(any(Job.class))).thenAnswer(invocation -> invocation.getArgument(0));

        RestClient.Builder builder = RestClient.builder().baseUrl(BASE_URL);
        server = MockRestServiceServer.bindTo(builder).build();

        Constructor<InstagramPublisherService> ctor = InstagramPublisherService.class
                .getDeclaredConstructor(InstagramProperties.class, RestClient.class, JobRepository.class);
        ctor.setAccessible(true);
        service = ctor.newInstance(props, builder.build(), jobRepository);
    }

    private Job createJob(List<String> urls) {
        Job job = new Job("spf13/cobra", JobStatus.APPROVED);
        job.setId(UUID.randomUUID());
        job.setImageUrls(urls);
        job.setCaption("Cobra makes Go CLIs simple.");
        job.setHashtags("golang,cli");
        return job;
    }

    @Test
    void req01_safeDefaultsAreWiredInMainApplicationPropertiesAndBean() throws Exception {
        assertThat(springInstagramProperties.isDryRun()).isTrue();
        assertThat(springInstagramProperties.getApiUrl()).isEqualTo(BASE_URL);

        Properties mainProps = new Properties();
        try (InputStream in = Files.newInputStream(Path.of("src/main/resources/application.properties"))) {
            mainProps.load(in);
        }
        assertThat(mainProps.getProperty("app.scheduling.enabled")).isEqualTo("${SCHEDULING_ENABLED:false}");
        assertThat(mainProps.getProperty("app.render.use-cloudinary")).isEqualTo("${USE_CLOUDINARY:false}");
        assertThat(mainProps.getProperty("instagram.api-url")).isEqualTo("${INSTAGRAM_API_URL:" + BASE_URL + "}");
        assertThat(mainProps.getProperty("resilience4j.retry.instances.instagram.retry-exceptions"))
                .isEqualTo("org.springframework.web.client.HttpClientErrorException$TooManyRequests");

        // Verify main application.properties binds cleanly (test application.properties shadows it)
        var mainSource = new MapConfigurationPropertySource(mainProps);
        mainSource.put("INSTAGRAM_API_URL", "http://127.0.0.1:9999");
        var binder = new Binder(mainSource);
        var boundRetryProps = binder.bind("resilience4j.retry", CommonRetryConfigurationProperties.class).get();
        assertThat(boundRetryProps.getInstances().get("instagram").getRetryExceptions())
                .containsExactly(HttpClientErrorException.TooManyRequests.class);
        assertThat(mainProps.getProperty("instagram.dry-run")).isEqualTo("${INSTAGRAM_DRY_RUN:true}");
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "",
            "   ",
            "./output/slide1.png",
            "C:\\temp\\slide1.png",
            "http://res.cloudinary.com/demo/image/upload/slide1.png",
            "https://",
            "https://   ",
            "ftp://example.com/slide1.png"
    })
    void req02_rejectsNonHttpsOrInvalidImageUrlsBeforeAnyMetaCall(String badUrl) {
        Job job = createJob(List.of("https://res.cloudinary.com/demo/slide1.png", badUrl));

        assertThatThrownBy(() -> service.publishCarousel(job))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("HTTPS");

        server.verify();
        verify(jobRepository, never()).save(any());
    }

    @Test
    void req02_rejectsNullOrEmptyImageUrlList() {
        Job nullListJob = createJob(null);
        Job emptyListJob = createJob(List.of());
        Job nullElementJob = createJob(Arrays.asList("https://res.cloudinary.com/demo/slide1.png", null));

        assertThatThrownBy(() -> service.publishCarousel(nullListJob))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.publishCarousel(emptyListJob))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.publishCarousel(nullElementJob))
                .isInstanceOf(IllegalArgumentException.class);

        server.verify();
    }

    @Test
    void req03AndReq04_pollsChildrenAndParentPersistsContainerIdAndPublishes() {
        Job job = createJob(List.of(
                "https://res.cloudinary.com/demo/slide1.png",
                "https://res.cloudinary.com/demo/slide2.png"));

        // Child 1 create + poll IN_PROGRESS -> FINISHED
        server.expect(requestTo(containsString("/" + ACCOUNT_ID + "/media?image_url=https")))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"id\":\"item-1\"}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(containsString("/item-1?fields=status_code")))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"status_code\":\"IN_PROGRESS\"}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(containsString("/item-1?fields=status_code")))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"status_code\":\"FINISHED\"}", MediaType.APPLICATION_JSON));

        // Child 2 create + poll FINISHED
        server.expect(requestTo(containsString("/" + ACCOUNT_ID + "/media?image_url=https")))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"id\":\"item-2\"}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(containsString("/item-2?fields=status_code")))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"status_code\":\"FINISHED\"}", MediaType.APPLICATION_JSON));

        // Parent carousel create -> persisted immediately before parent poll & publish
        server.expect(requestTo(containsString("/" + ACCOUNT_ID + "/media?media_type=CAROUSEL")))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"id\":\"carousel-99\"}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(containsString("/carousel-99?fields=status_code")))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"status_code\":\"FINISHED\"}", MediaType.APPLICATION_JSON));

        // Publish
        server.expect(requestTo(containsString("/" + ACCOUNT_ID + "/media_publish?creation_id=carousel-99")))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"id\":\"media-777\"}", MediaType.APPLICATION_JSON));

        List<String> savedSnapshots = new ArrayList<>();
        when(jobRepository.save(any(Job.class))).thenAnswer(invocation -> {
            Job saved = invocation.getArgument(0);
            savedSnapshots.add(saved.getInstagramContainerId() + "|" + saved.getInstagramMediaId());
            return saved;
        });

        service.publishCarousel(job);

        server.verify();
        assertThat(job.getInstagramContainerId()).isEqualTo("carousel-99");
        assertThat(job.getInstagramMediaId()).isEqualTo("media-777");
        assertThat(savedSnapshots).containsExactly(
                "carousel-99|null",
                "carousel-99|media-777");
    }

    @Test
    void req04_resumesFromPersistedContainerIdWithoutRecreatingContainers() {
        Job job = createJob(List.of("https://res.cloudinary.com/demo/slide1.png"));
        job.setInstagramContainerId("carousel-existing");

        server.expect(requestTo(containsString("/carousel-existing?fields=status_code")))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"status_code\":\"FINISHED\"}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(containsString("/" + ACCOUNT_ID + "/media_publish?creation_id=carousel-existing")))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"id\":\"media-888\"}", MediaType.APPLICATION_JSON));

        service.publishCarousel(job);

        server.verify();
        assertThat(job.getInstagramContainerId()).isEqualTo("carousel-existing");
        assertThat(job.getInstagramMediaId()).isEqualTo("media-888");
        verify(jobRepository, times(1)).save(job);
    }

    @Test
    void req04_skipsDuplicatePublishWhenInstagramMediaIdAlreadyPersisted() {
        Job job = createJob(List.of("https://res.cloudinary.com/demo/slide1.png"));
        job.setInstagramContainerId("carousel-already-done");
        job.setInstagramMediaId("media-already-live");

        service.publishCarousel(job);

        server.verify();
        verify(jobRepository, never()).save(any());
    }

    @Test
    void createCarouselContainerSafelyEncodesBracesAndSpecialCharsInCaption() {
        Job job = createJob(List.of("https://res.cloudinary.com/demo/slide1.png"));
        job.setCaption("Go tip: func main() { fmt.Println(\"a&b\") }");
        job.setHashtags("golang,cli");

        server.expect(requestTo(containsString("/" + ACCOUNT_ID + "/media?image_url=")))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"id\":\"item-1\"}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(containsString("/item-1?fields=status_code")))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"status_code\":\"FINISHED\"}", MediaType.APPLICATION_JSON));
        server.expect(req -> {
                    String rawQuery = req.getURI().getRawQuery();
                    assertThat(rawQuery)
                            .isNotNull()
                            .contains("media_type=CAROUSEL")
                            .contains("%7B")
                            .contains("%7D")
                            .contains("%26")
                            .contains("%23golang");
                })
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"id\":\"carousel-braces\"}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(containsString("/carousel-braces?fields=status_code")))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"status_code\":\"FINISHED\"}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(containsString("/" + ACCOUNT_ID + "/media_publish?creation_id=carousel-braces")))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"id\":\"media-braces\"}", MediaType.APPLICATION_JSON));

        service.publishCarousel(job);

        server.verify();
        assertThat(job.getInstagramContainerId()).isEqualTo("carousel-braces");
        assertThat(job.getInstagramMediaId()).isEqualTo("media-braces");
    }

    @Test
    void req17_childContainerErrorAbortsWithoutCreatingParentOrPublishing() {
        Job job = createJob(List.of("https://res.cloudinary.com/demo/slide1.png"));

        server.expect(requestTo(containsString("/" + ACCOUNT_ID + "/media?image_url=https")))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"id\":\"item-bad\"}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(containsString("/item-bad?fields=status_code")))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"status_code\":\"ERROR\"}", MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> service.publishCarousel(job))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("status_code=ERROR");

        server.verify();
        assertThat(job.getInstagramContainerId()).isNull();
        assertThat(job.getInstagramMediaId()).isNull();
    }

    @Test
    void req17_parentPollingHttpErrorAbortsWithoutPublishing() {
        Job job = createJob(List.of("https://res.cloudinary.com/demo/slide1.png"));
        job.setInstagramContainerId("carousel-poll-fail");

        server.expect(requestTo(containsString("/carousel-poll-fail?fields=status_code")))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withStatus(HttpStatus.INTERNAL_SERVER_ERROR));

        assertThatThrownBy(() -> service.publishCarousel(job))
                .isInstanceOf(HttpServerErrorException.InternalServerError.class);

        server.verify();
        assertThat(job.getInstagramMediaId()).isNull();
    }

    @Test
    void req17_missingStatusCodeTimesOutWithoutPublishing() {
        Job job = createJob(List.of("https://res.cloudinary.com/demo/slide1.png"));
        job.setInstagramContainerId("carousel-timeout");

        for (int i = 0; i < 3; i++) {
            server.expect(requestTo(containsString("/carousel-timeout?fields=status_code")))
                    .andExpect(method(HttpMethod.GET))
                    .andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));
        }

        assertThatThrownBy(() -> service.publishCarousel(job))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Timed out")
                .hasMessageContaining("MISSING");

        server.verify();
        assertThat(job.getInstagramMediaId()).isNull();
    }

    @Test
    void req05_dryRunSkipsMetaCallsAndSchedulerLeavesJobApproved() {
        props.setDryRun(true);
        props.getAccount().setId("");
        props.getAccess().setToken("");

        Job job = createJob(List.of("https://res.cloudinary.com/demo/slide1.png"));
        job.setScheduledAt(Instant.now().minus(1, ChronoUnit.MINUTES));

        JobEventService eventService = mock(JobEventService.class);
        when(jobRepository.findReadyToPublish(eq(JobStatus.APPROVED), any(Instant.class)))
                .thenReturn(List.of(job));

        PublisherScheduler scheduler = new PublisherScheduler(jobRepository, service, eventService);
        scheduler.schedulePublishing();

        server.verify();
        assertThat(job.getStatus()).isEqualTo(JobStatus.APPROVED);
        assertThat(job.getInstagramMediaId()).isNull();
        verify(eventService).publish(
                eq(job.getId()),
                eq(JobStatus.APPROVED),
                containsStringMatcher("Dry-run validated"));
    }

    private static String containsStringMatcher(String expected) {
        return org.mockito.ArgumentMatchers.argThat(msg -> msg != null && msg.contains(expected));
    }

    @Test
    void req18_oauthTokenExpiryErrorLogsActionableWarningAndRethrows() {
        Logger logger = (Logger) LoggerFactory.getLogger(InstagramPublisherService.class);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);

        try {
            Job job = createJob(List.of("https://res.cloudinary.com/demo/slide1.png"));
            job.setInstagramContainerId("carousel-auth-fail");

            server.expect(requestTo(containsString("/carousel-auth-fail?fields=status_code")))
                    .andExpect(method(HttpMethod.GET))
                    .andRespond(withStatus(HttpStatus.BAD_REQUEST)
                            .contentType(MediaType.APPLICATION_JSON)
                            .body("{\"error\":{\"message\":\"Error validating access token: Session has expired\",\"type\":\"OAuthException\",\"code\":190}}"));

            assertThatThrownBy(() -> service.publishCarousel(job))
                    .isInstanceOf(HttpClientErrorException.BadRequest.class);

            server.verify();
            assertThat(appender.list)
                    .anyMatch(event -> event.getLevel() == Level.WARN
                            && event.getFormattedMessage().contains("INSTAGRAM_ACCESS_TOKEN"));
        } finally {
            logger.detachAppender(appender);
            appender.stop();
        }
    }
}
