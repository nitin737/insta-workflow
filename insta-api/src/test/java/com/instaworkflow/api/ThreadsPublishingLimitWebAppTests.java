package com.instaworkflow.api;

import com.instaworkflow.api.entity.InstagramAccountStoredStatus;
import com.instaworkflow.api.entity.PostInsight;
import com.instaworkflow.api.entity.ThreadsAccount;
import com.instaworkflow.api.repository.PostInsightRepository;
import com.instaworkflow.api.repository.ThreadsAccountRepository;
import com.instaworkflow.api.service.ThreadsTokenCryptoService;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@TestPropertySource(properties = {
        "threads.encryption.key=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
        "threads.encryption.key-version=1"
})
class ThreadsPublishingLimitWebAppTests {

    private static HttpServer stubServer;
    private static final AtomicInteger stubStatus = new AtomicInteger(200);
    private static volatile String stubBody = "{}";

    @BeforeAll
    static void startStubServer() throws IOException {
        stubServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        stubServer.createContext("/", exchange -> {
            byte[] bytes = stubBody.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(stubStatus.get(), bytes.length);
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(bytes);
            }
        });
        stubServer.start();
    }

    @AfterAll
    static void stopStubServer() {
        if (stubServer != null) {
            stubServer.stop(0);
        }
    }

    @DynamicPropertySource
    static void registerThreadsApiUrl(DynamicPropertyRegistry registry) {
        registry.add("threads.api-url", () -> "http://127.0.0.1:" + stubServer.getAddress().getPort());
    }

    @Autowired
    private WebApplicationContext webApplicationContext;
    @Autowired
    private ThreadsAccountRepository threadsAccountRepository;
    @Autowired
    private PostInsightRepository postInsightRepository;
    @Autowired
    private ThreadsTokenCryptoService cryptoService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        postInsightRepository.deleteAll();
        threadsAccountRepository.deleteAll();
        mockMvc = MockMvcBuilders.webAppContextSetup(webApplicationContext).build();
    }

    @AfterEach
    void tearDown() {
        postInsightRepository.deleteAll();
        threadsAccountRepository.deleteAll();
    }

    @Test
    void fullWebAppContext_servesPublishingLimit200AndRedacted502AndPlatformScopedAnalytics() throws Exception {
        // 404 for unknown account
        mockMvc.perform(get("/api/v1/threads-accounts/" + UUID.randomUUID() + "/publishing-limit"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").exists());

        // 200 OK with real ThreadsPublishingLimitService + Jackson 3 MVC converter pipeline
        Instant now = Instant.now();
        UUID activeId = UUID.randomUUID();
        ThreadsAccount active = new ThreadsAccount();
        active.setId(activeId);
        active.setTenantId(1L);
        active.setThreadsUserId("th-active-1");
        active.setHandle("@active_th");
        active.setEncryptedAccessToken(cryptoService.encrypt("live-secret-token-9876", 1L, activeId));
        active.setTokenUpdatedAt(now);
        active.setStatus(InstagramAccountStoredStatus.ACTIVE);
        active.setCreatedAt(now);
        active.setUpdatedAt(now);
        active = threadsAccountRepository.saveAndFlush(active);

        stubStatus.set(200);
        stubBody = """
                {
                  "data": [
                    {
                      "quota_usage": 14,
                      "config": {
                        "quota_total": 250,
                        "quota_duration": 86400
                      }
                    }
                  ]
                }
                """;
        mockMvc.perform(get("/api/v1/threads-accounts/" + active.getId() + "/publishing-limit"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.quotaUsage", is(14)))
                .andExpect(jsonPath("$.quotaTotal", is(250)))
                .andExpect(jsonPath("$.durationSeconds", is(86400)));

        // 502 with access_token redacted in HTTP JSON response body
        stubStatus.set(500);
        stubBody = "{\"error\":\"upstream blew up with access_token=live-secret-token-9876\"}";
        mockMvc.perform(get("/api/v1/threads-accounts/" + active.getId() + "/publishing-limit"))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.error", not(containsString("live-secret-token-9876"))));

        // 502 when account is disconnected
        ThreadsAccount disconnected = new ThreadsAccount();
        disconnected.setId(UUID.randomUUID());
        disconnected.setTenantId(1L);
        disconnected.setThreadsUserId("th-disc-" + UUID.randomUUID());
        disconnected.setHandle("@disconnected_th");
        disconnected.setStatus(InstagramAccountStoredStatus.DISCONNECTED);
        disconnected.setCreatedAt(now);
        disconnected.setUpdatedAt(now);
        disconnected = threadsAccountRepository.saveAndFlush(disconnected);

        mockMvc.perform(get("/api/v1/threads-accounts/" + disconnected.getId() + "/publishing-limit"))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.error").exists());

        // Seed 1 INSTAGRAM insight + 1 THREADS insight
        PostInsight ig = new PostInsight();
        ig.setPlatform("INSTAGRAM");
        ig.setInstagramMediaId("ig-1");
        ig.setPillar("Go Bites");
        ig.setTone("educational");
        ig.setImpressions(100);
        ig.setReach(80);
        ig.setLikes(10);
        ig.setEngagementScore(12.5);
        postInsightRepository.saveAndFlush(ig);

        PostInsight th = new PostInsight();
        th.setPlatform("THREADS");
        th.setThreadsAccountId(active.getId());
        th.setThreadsMediaId("th-1");
        th.setPillar("Go Bites");
        th.setTone("punchy");
        th.setImpressions(300);
        th.setReach(300);
        th.setLikes(30);
        th.setEngagementScore(10.0);
        postInsightRepository.saveAndFlush(th);

        // Unscoped summary defaults to INSTAGRAM only (REQ-14 backward compatibility)
        mockMvc.perform(get("/api/v1/analytics/summary"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalSamples", is(1)));

        mockMvc.perform(get("/api/v1/analytics/summary").param("platform", "THREADS"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalSamples", is(1)));

        mockMvc.perform(get("/api/v1/analytics/summary").param("platform", "ALL"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalSamples", is(2)))
                .andExpect(jsonPath("$.formatMetrics.THREADS.postCount", is(1)));

        mockMvc.perform(get("/api/v1/analytics/summary").param("threadsAccountId", active.getId().toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalSamples", is(1)));

        mockMvc.perform(get("/api/v1/analytics/posts").param("platform", "THREADS"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].platform", is("THREADS")))
                .andExpect(jsonPath("$[0].threadsMediaId", is("th-1")));

        mockMvc.perform(get("/api/v1/analytics/trends").param("platform", "THREADS"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isArray());

        // Invalid platform or conflicting account+platform combinations return 400
        mockMvc.perform(get("/api/v1/analytics/summary").param("platform", "INVALID"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/v1/analytics/summary")
                        .param("instagramAccountId", UUID.randomUUID().toString())
                        .param("platform", "THREADS"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/v1/analytics/summary")
                        .param("threadsAccountId", active.getId().toString())
                        .param("platform", "INSTAGRAM"))
                .andExpect(status().isBadRequest());
    }
}
