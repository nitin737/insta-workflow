package com.instaworkflow.api;

import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.repository.JobRepository;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;

@Tag("e2e")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(PublishingAndUploadBoundaryE2eTests.StubCleanupConfig.class)
class PublishingAndUploadBoundaryE2eTests {

    private static final byte[] PNG_HEADER = new byte[]{
            (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A
    };

    private static HttpServer META_STUB;
    private static volatile int STUB_PORT = 0;
    private static final AtomicInteger FAIL_REMAINING = new AtomicInteger(0);
    private static final AtomicInteger FAIL_STATUS_CODE = new AtomicInteger(429);
    private static final List<Long> ITEM_MEDIA_POST_TIMESTAMPS_NS = new CopyOnWriteArrayList<>();

    private static synchronized int ensureStubStarted() {
        if (Boolean.getBoolean("spring.aot.processing")) {
            return 0;
        }
        if (META_STUB == null) {
            try {
                META_STUB = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
                META_STUB.createContext("/", PublishingAndUploadBoundaryE2eTests::handleMetaStubRequest);
                META_STUB.start();
                STUB_PORT = META_STUB.getAddress().getPort();
            } catch (IOException ex) {
                throw new IllegalStateException("Failed to start local Meta stub server", ex);
            }
        }
        return STUB_PORT;
    }

    @TestConfiguration
    static class StubCleanupConfig {
        @Bean
        DisposableBean metaStubCleanup() {
            return PublishingAndUploadBoundaryE2eTests::stopStubServer;
        }
    }

    @LocalServerPort
    private int port;

    @Autowired
    private JobRepository jobRepository;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .build();

    @DynamicPropertySource
    static void overrideProperties(DynamicPropertyRegistry registry) {
        int port = ensureStubStarted();
        registry.add("instagram.api-url", () -> "http://127.0.0.1:" + port);
        registry.add("instagram.dry-run", () -> "false");
        registry.add("instagram.account.id", () -> "dummy-account");
        registry.add("instagram.access.token", () -> "dummy-token");
        registry.add("instagram.poll-max-attempts", () -> "3");
        registry.add("instagram.poll-interval-ms", () -> "10");
        registry.add("app.scheduling.enabled", () -> "false");
        registry.add("app.render.use-cloudinary", () -> "false");
        registry.add("resilience4j.retry.instances.instagram.max-attempts", () -> "3");
        registry.add("resilience4j.retry.instances.instagram.wait-duration", () -> "100ms");
        registry.add("resilience4j.retry.instances.instagram.enable-exponential-backoff", () -> "true");
        registry.add("resilience4j.retry.instances.instagram.exponential-backoff-multiplier", () -> "2");
        registry.add("resilience4j.retry.instances.instagram.retry-exceptions",
                () -> "org.springframework.web.client.HttpClientErrorException$TooManyRequests");
        registry.add("spring.servlet.multipart.max-file-size", () -> "64KB");
        registry.add("spring.servlet.multipart.max-request-size", () -> "128KB");
    }

    @AfterAll
    static synchronized void stopStubServer() {
        if (META_STUB != null) {
            META_STUB.stop(0);
            META_STUB = null;
            STUB_PORT = 0;
        }
    }

    @BeforeEach
    void resetStub() {
        FAIL_REMAINING.set(0);
        FAIL_STATUS_CODE.set(429);
        ITEM_MEDIA_POST_TIMESTAMPS_NS.clear();
    }

    private static void handleMetaStubRequest(HttpExchange exchange) throws IOException {
        String method = exchange.getRequestMethod();
        String path = exchange.getRequestURI().getPath();
        String query = exchange.getRequestURI().getRawQuery();
        query = query == null ? "" : query;

        int statusCode = 200;
        String jsonBody;

        if ("POST".equals(method) && path.endsWith("/media") && query.contains("is_carousel_item=true")) {
            ITEM_MEDIA_POST_TIMESTAMPS_NS.add(System.nanoTime());
            if (FAIL_REMAINING.getAndDecrement() > 0) {
                statusCode = FAIL_STATUS_CODE.get();
                jsonBody = statusCode == 429
                        ? "{\"error\":{\"message\":\"Too many requests\",\"code\":4}}"
                        : "{\"error\":{\"message\":\"Invalid OAuth access token\",\"type\":\"OAuthException\",\"code\":190}}";
            } else {
                jsonBody = "{\"id\":\"item-1\"}";
            }
        } else if ("GET".equals(method) && (path.endsWith("/item-1") || path.endsWith("/carousel-1"))) {
            jsonBody = "{\"status_code\":\"FINISHED\"}";
        } else if ("POST".equals(method) && path.endsWith("/media") && query.contains("media_type=CAROUSEL")) {
            jsonBody = "{\"id\":\"carousel-1\"}";
        } else if ("POST".equals(method) && path.endsWith("/media_publish")) {
            jsonBody = "{\"id\":\"media-final-1\"}";
        } else {
            statusCode = 404;
            jsonBody = "{\"error\":\"unexpected stub request: " + method + " " + path + "\"}";
        }

        byte[] bytes = jsonBody.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json");
        exchange.sendResponseHeaders(statusCode, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }

    private Job saveApprovedJob(String topic) {
        Job job = new Job(topic, JobStatus.APPROVED);
        job.setImageUrls(List.of("https://res.cloudinary.com/demo/image/upload/slide1.png"));
        job.setCaption("E2E retry test");
        job.setScheduledAt(Instant.now().minus(1, ChronoUnit.MINUTES));
        return jobRepository.save(job);
    }

    private static byte[] sizedPngBytes(int totalBytes) {
        byte[] data = Arrays.copyOf(PNG_HEADER, totalBytes);
        for (int i = PNG_HEADER.length; i < totalBytes; i++) {
            data[i] = (byte) (i & 0x7F);
        }
        return data;
    }

    private HttpResponse<String> postMultipartUpload(String topic, List<byte[]> files) throws Exception {
        String boundary = "----InstaWorkflowBoundary" + System.nanoTime();
        ByteArrayOutputStream body = new ByteArrayOutputStream();

        body.write(("--" + boundary + "\r\n").getBytes(StandardCharsets.UTF_8));
        body.write("Content-Disposition: form-data; name=\"topic\"\r\n\r\n".getBytes(StandardCharsets.UTF_8));
        body.write((topic + "\r\n").getBytes(StandardCharsets.UTF_8));

        for (int i = 0; i < files.size(); i++) {
            body.write(("--" + boundary + "\r\n").getBytes(StandardCharsets.UTF_8));
            body.write(("Content-Disposition: form-data; name=\"files\"; filename=\"slide_" + (i + 1) + ".png\"\r\n")
                    .getBytes(StandardCharsets.UTF_8));
            body.write("Content-Type: image/png\r\n\r\n".getBytes(StandardCharsets.UTF_8));
            body.write(files.get(i));
            body.write("\r\n".getBytes(StandardCharsets.UTF_8));
        }
        body.write(("--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create("http://127.0.0.1:" + port + "/api/v1/carousels/upload"))
                .header("Content-Type", "multipart/form-data; boundary=" + boundary)
                .timeout(Duration.ofSeconds(15))
                .POST(HttpRequest.BodyPublishers.ofByteArray(body.toByteArray()))
                .build();

        return httpClient.send(request, HttpResponse.BodyHandlers.ofString());
    }

    @Test
    void retryOn429ExhaustsThreeAttemptsWithExponentialBackoffAndFailsJob() throws Exception {
        FAIL_REMAINING.set(10);
        Job job = saveApprovedJob("e2e-429-exhaust");

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create("http://127.0.0.1:" + port + "/api/v1/carousels/" + job.getId() + "/publish-now"))
                .timeout(Duration.ofSeconds(15))
                .POST(HttpRequest.BodyPublishers.noBody())
                .build();

        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());

        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.body()).contains("\"status\":\"PUBLISH_FAILED\"");

        assertThat(ITEM_MEDIA_POST_TIMESTAMPS_NS)
                .as("Resilience4j @Retry(name='instagram') must execute 3 attempts on HTTP 429")
                .hasSize(3);

        long firstGapMs = Duration.ofNanos(ITEM_MEDIA_POST_TIMESTAMPS_NS.get(1) - ITEM_MEDIA_POST_TIMESTAMPS_NS.get(0)).toMillis();
        long secondGapMs = Duration.ofNanos(ITEM_MEDIA_POST_TIMESTAMPS_NS.get(2) - ITEM_MEDIA_POST_TIMESTAMPS_NS.get(1)).toMillis();
        assertThat(firstGapMs).isGreaterThanOrEqualTo(80L);
        assertThat(secondGapMs).isGreaterThanOrEqualTo(160L);

        Job reloaded = jobRepository.findById(job.getId()).orElseThrow();
        assertThat(reloaded.getStatus()).isEqualTo(JobStatus.PUBLISH_FAILED);
        assertThat(reloaded.getErrorMessage()).contains("429");
    }

    @Test
    void retryOn429RecoversOnThirdAttemptAndPublishesOverRealHttp() throws Exception {
        FAIL_REMAINING.set(2);
        Job job = saveApprovedJob("e2e-429-recover");

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create("http://127.0.0.1:" + port + "/api/v1/carousels/" + job.getId() + "/publish-now"))
                .timeout(Duration.ofSeconds(15))
                .POST(HttpRequest.BodyPublishers.noBody())
                .build();

        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());

        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.body()).contains("\"status\":\"PUBLISHED\"");
        assertThat(response.body()).contains("\"instagramMediaId\":\"media-final-1\"");

        assertThat(ITEM_MEDIA_POST_TIMESTAMPS_NS).hasSize(3);

        Job reloaded = jobRepository.findById(job.getId()).orElseThrow();
        assertThat(reloaded.getStatus()).isEqualTo(JobStatus.PUBLISHED);
        assertThat(reloaded.getInstagramContainerId()).isEqualTo("carousel-1");
        assertThat(reloaded.getInstagramMediaId()).isEqualTo("media-final-1");
    }

    @Test
    void nonRetryable400OAuthErrorFailsImmediatelyWithoutRetry() throws Exception {
        FAIL_STATUS_CODE.set(400);
        FAIL_REMAINING.set(10);
        Job job = saveApprovedJob("e2e-400-no-retry");

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create("http://127.0.0.1:" + port + "/api/v1/carousels/" + job.getId() + "/publish-now"))
                .timeout(Duration.ofSeconds(15))
                .POST(HttpRequest.BodyPublishers.noBody())
                .build();

        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());

        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.body()).contains("\"status\":\"PUBLISH_FAILED\"");
        assertThat(ITEM_MEDIA_POST_TIMESTAMPS_NS)
                .as("HTTP 400 OAuthException must NOT be retried")
                .hasSize(1);
    }

    @Test
    void uploadRejectsSingleFileExceedingMaxFileSizeWithoutPersistingJob() throws Exception {
        long countBefore = jobRepository.count();
        byte[] oversizedFile = sizedPngBytes(80 * 1024); // > 64KB max-file-size

        HttpResponse<String> response = postMultipartUpload("e2e-oversized-file", List.of(oversizedFile));

        assertThat(response.statusCode()).isGreaterThanOrEqualTo(400);
        assertThat(jobRepository.count()).isEqualTo(countBefore);
    }

    @Test
    void uploadRejectsTotalRequestExceedingMaxRequestSizeWithoutPersistingJob() throws Exception {
        long countBefore = jobRepository.count();
        byte[] chunk = sizedPngBytes(50 * 1024); // each < 64KB, 3 * 50KB = 150KB > 128KB max-request-size

        HttpResponse<String> response = postMultipartUpload("e2e-oversized-request", List.of(chunk, chunk, chunk));

        assertThat(response.statusCode()).isGreaterThanOrEqualTo(400);
        assertThat(jobRepository.count()).isEqualTo(countBefore);
    }
}
