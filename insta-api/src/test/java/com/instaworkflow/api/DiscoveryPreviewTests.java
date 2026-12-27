package com.instaworkflow.api;

import com.instaworkflow.api.config.InstagramProperties;
import com.instaworkflow.api.controller.DiscoveryController;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.service.GenerationService;
import com.instaworkflow.api.service.GitHubDiscoveryService;
import com.instaworkflow.api.service.GitHubMetadataService;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class DiscoveryPreviewTests {

    private static final String TEST_GITHUB_TOKEN = "ghp_super_secret_test_token_12345";

    @Autowired
    private JobRepository jobRepository;

    @Autowired
    private WebApplicationContext webApplicationContext;

    private HttpServer mockGitHubServer;
    private String mockGitHubBaseUrl;
    private AtomicReference<String> lastRequestUri;
    private AtomicReference<String> lastAuthHeader;
    private AtomicReference<MockResponse> nextResponse;
    private GenerationService mockGenerationService;

    private record MockResponse(int status, String body, long delayMs) {}

    @BeforeEach
    void setUp() throws IOException {
        jobRepository.deleteAll();
        lastRequestUri = new AtomicReference<>();
        lastAuthHeader = new AtomicReference<>();
        nextResponse = new AtomicReference<>(new MockResponse(200, "{\"items\":[]}", 0));
        mockGenerationService = mock(GenerationService.class);

        mockGitHubServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        mockGitHubServer.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
        mockGitHubServer.createContext("/search/repositories", this::handleSearchRequest);
        mockGitHubServer.start();
        mockGitHubBaseUrl = "http://127.0.0.1:" + mockGitHubServer.getAddress().getPort();
    }

    @AfterEach
    void tearDown() {
        if (mockGitHubServer != null) {
            mockGitHubServer.stop(0);
        }
    }

    private void handleSearchRequest(HttpExchange exchange) throws IOException {
        lastRequestUri.set(exchange.getRequestURI().toString());
        lastAuthHeader.set(exchange.getRequestHeaders().getFirst("Authorization"));
        MockResponse response = nextResponse.get();
        if (response.delayMs() > 0) {
            try {
                Thread.sleep(response.delayMs());
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }
        byte[] bytes = response.body().getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json");
        try {
            exchange.sendResponseHeaders(response.status(), bytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(bytes);
            }
        } catch (IOException ignored) {
            // Client timed out and closed connection before delayed response completed
        }
    }

    private MockMvc buildStandaloneMockMvc(boolean groundingEnabled) {
        return buildStandaloneMockMvc(groundingEnabled, 5000);
    }

    private MockMvc buildStandaloneMockMvc(boolean groundingEnabled, int readTimeoutMs) {
        GitHubMetadataService metadataService = new GitHubMetadataService(
                mockGitHubBaseUrl, TEST_GITHUB_TOKEN, groundingEnabled, readTimeoutMs);
        GitHubDiscoveryService discoveryService = new GitHubDiscoveryService(
                metadataService, jobRepository, mockGenerationService, false);
        InstagramProperties instagramProperties = new InstagramProperties();
        instagramProperties.setDryRun(true);
        DiscoveryController controller = new DiscoveryController(discoveryService, instagramProperties);
        return MockMvcBuilders.standaloneSetup(controller).build();
    }

    @Test
    void optionsPreflightOnPreviewAllowsWildcardCors() throws Exception {
        MockMvc webMvc = MockMvcBuilders.webAppContextSetup(webApplicationContext).build();
        webMvc.perform(options("/api/v1/discovery/preview")
                        .header("Origin", "http://localhost:3000")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "*"));
    }

    @Test
    void previewReturnsBareArrayMarksAlreadyCoveredAndCreatesNoJobs() throws Exception {
        // Case-insensitive match against persisted job
        jobRepository.saveAndFlush(new Job("BurntSushi/Ripgrep", JobStatus.COMPLETED));
        long initialJobCount = jobRepository.count();

        nextResponse.set(new MockResponse(200, """
                {
                  "items": [
                    {"full_name": "BurntSushi/ripgrep"},
                    {"full_name": "sharkdp/bat"},
                    {"full_name": "tokio-rs/tokio"}
                  ]
                }
                """, 0));

        MockMvc mockMvc = buildStandaloneMockMvc(true);
        MvcResult result = mockMvc.perform(get("/api/v1/discovery/preview")
                        .param("pillar", "Rust Systems")
                        .param("tone", "deep-dive")
                        .param("limit", "3"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(3)))
                .andExpect(jsonPath("$[0].fullName", is("BurntSushi/ripgrep")))
                .andExpect(jsonPath("$[0].sourceUrl", is("https://github.com/BurntSushi/ripgrep")))
                .andExpect(jsonPath("$[0].language", is("Rust")))
                .andExpect(jsonPath("$[0].alreadyCovered", is(true)))
                .andExpect(jsonPath("$[1].fullName", is("sharkdp/bat")))
                .andExpect(jsonPath("$[1].sourceUrl", is("https://github.com/sharkdp/bat")))
                .andExpect(jsonPath("$[1].language", is("Rust")))
                .andExpect(jsonPath("$[1].alreadyCovered", is(false)))
                .andExpect(jsonPath("$[2].fullName", is("tokio-rs/tokio")))
                .andExpect(jsonPath("$[2].alreadyCovered", is(false)))
                .andReturn();

        assertThat(result.getResponse().getContentAsString()).doesNotContain(TEST_GITHUB_TOKEN);
        assertThat(lastAuthHeader.get()).isEqualTo("Bearer " + TEST_GITHUB_TOKEN);
        assertThat(lastRequestUri.get()).contains("language:Rust").contains("per_page=3").contains("stars:%3E500");
        assertThat(jobRepository.count()).isEqualTo(initialJobCount);
        verifyNoInteractions(mockGenerationService);
    }

    @Test
    void blankPillarDefaultsToGoBitesAndGoLanguage() throws Exception {
        nextResponse.set(new MockResponse(200, """
                {"items": [{"full_name": "gin-gonic/gin"}]}
                """, 0));

        MockMvc mockMvc = buildStandaloneMockMvc(true);
        mockMvc.perform(get("/api/v1/discovery/preview")
                        .param("pillar", "   "))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].language", is("Go")))
                .andExpect(jsonPath("$[0].fullName", is("gin-gonic/gin")));

        assertThat(lastRequestUri.get()).contains("language:Go").contains("per_page=5");
    }

    @Test
    void invalidLimitReturnsBadRequestWithoutSilentlyClamping() throws Exception {
        MockMvc mockMvc = buildStandaloneMockMvc(true);

        mockMvc.perform(get("/api/v1/discovery/preview").param("limit", "0"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", is("'limit' must be between 1 and 10.")));

        mockMvc.perform(get("/api/v1/discovery/preview").param("limit", "11"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", is("'limit' must be between 1 and 10.")));

        assertThat(lastRequestUri.get()).isNull();
    }

    @Test
    void disabledGroundingReturnsServiceUnavailable() throws Exception {
        MockMvc mockMvc = buildStandaloneMockMvc(false);

        MvcResult result = mockMvc.perform(get("/api/v1/discovery/preview"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.error", is("GitHub discovery is disabled.")))
                .andReturn();

        assertThat(result.getResponse().getContentAsString()).doesNotContain(TEST_GITHUB_TOKEN);
        assertThat(lastRequestUri.get()).isNull();
    }

    @Test
    void upstreamGitHubRateLimitReturnsBadGatewayWithoutLeakingToken() throws Exception {
        nextResponse.set(new MockResponse(429,
                "{\"message\":\"API rate limit exceeded\",\"echo\":\"" + TEST_GITHUB_TOKEN + "\"}", 0));

        MockMvc mockMvc = buildStandaloneMockMvc(true);
        MvcResult result = mockMvc.perform(get("/api/v1/discovery/preview"))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.error", containsString("GitHub discovery search failed:")))
                .andExpect(jsonPath("$.error", containsString("429")))
                .andReturn();

        assertThat(result.getResponse().getContentAsString()).doesNotContain(TEST_GITHUB_TOKEN);
    }

    @Test
    void upstreamGitHubTimeoutReturnsBadGateway() throws Exception {
        nextResponse.set(new MockResponse(200, "{\"items\":[]}", 1000));

        MockMvc mockMvc = buildStandaloneMockMvc(true, 150);
        MvcResult result = mockMvc.perform(get("/api/v1/discovery/preview"))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.error", containsString("GitHub discovery search failed:")))
                .andReturn();

        assertThat(result.getResponse().getContentAsString()).doesNotContain(TEST_GITHUB_TOKEN);
    }

    @Test
    void upstreamMalformedJsonReturnsBadGateway() throws Exception {
        nextResponse.set(new MockResponse(200, "{not valid json", 0));

        MockMvc mockMvc = buildStandaloneMockMvc(true);
        MvcResult result = mockMvc.perform(get("/api/v1/discovery/preview"))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.error", containsString("GitHub discovery search failed:")))
                .andReturn();

        assertThat(result.getResponse().getContentAsString()).doesNotContain(TEST_GITHUB_TOKEN);
    }

    @Test
    void upstreamMissingItemsFieldReturnsBadGateway() throws Exception {
        nextResponse.set(new MockResponse(200, "{\"total_count\": 0}", 0));

        MockMvc mockMvc = buildStandaloneMockMvc(true);
        MvcResult result = mockMvc.perform(get("/api/v1/discovery/preview"))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.error", containsString("GitHub discovery search failed:")))
                .andReturn();

        assertThat(result.getResponse().getContentAsString()).doesNotContain(TEST_GITHUB_TOKEN);
    }

    @Test
    void upstreamEmptyItemsArrayReturnsOkEmptyArray() throws Exception {
        nextResponse.set(new MockResponse(200, "{\"items\": []}", 0));

        MockMvc mockMvc = buildStandaloneMockMvc(true);
        mockMvc.perform(get("/api/v1/discovery/preview"))
                .andExpect(status().isOk())
                .andExpect(content().json("[]"));
    }

    @Test
    void triggerEndpointPreservesSilentFallbackOnGitHubFailure() throws Exception {
        nextResponse.set(new MockResponse(429, "{\"message\":\"rate limited\"}", 0));

        MockMvc mockMvc = buildStandaloneMockMvc(true);
        MvcResult result = mockMvc.perform(post("/api/v1/discovery/trigger")
                        .param("pillar", "Go Bites")
                        .param("tone", "educational")
                        .param("limit", "2"))
                .andExpect(status().isAccepted())
                .andExpect(content().json("[]"))
                .andReturn();

        assertThat(result.getResponse().getContentAsString()).doesNotContain(TEST_GITHUB_TOKEN);
        verifyNoInteractions(mockGenerationService);
    }
}
