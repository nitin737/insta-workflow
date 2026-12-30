package com.instaworkflow.api;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.controller.BrandKitController;
import com.instaworkflow.api.controller.StudioPreviewController;
import com.instaworkflow.api.dto.BrandThemePayload;
import com.instaworkflow.api.entity.BrandKitEntity;
import com.instaworkflow.api.repository.BrandKitRepository;
import com.instaworkflow.api.service.RenderingService;
import com.instaworkflow.api.service.storage.StorageService;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.thymeleaf.TemplateEngine;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class StudioPreviewAndBrandParityTests {

    private static HttpServer stubRendererServer;
    private static final AtomicReference<String> stubCapturedBody = new AtomicReference<>();

    @Autowired
    private WebApplicationContext webApplicationContext;

    @DynamicPropertySource
    static void configureStubRenderer(DynamicPropertyRegistry registry) throws IOException {
        stubRendererServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        stubRendererServer.createContext("/render", exchange -> {
            stubCapturedBody.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] response = """
                    {
                      "html": "<!DOCTYPE html><html><body>WEBAPP SSR OK</body></html>",
                      "slideCount": 1,
                      "slideIds": ["slide-1"],
                      "theme": {
                        "name": "go",
                        "primary": "#0B0F19",
                        "secondary": "#1E293B",
                        "accent": "#00ADD8",
                        "neon": "#8B5CF6",
                        "bright": "#F8FAFC",
                        "muted": "#94A3B8",
                        "language": "go",
                        "bgStyle": "radial",
                        "fontPair": "space-jetbrains"
                      },
                      "format": "carousel"
                    }
                    """.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, response.length);
            exchange.getResponseBody().write(response);
            exchange.close();
        });
        stubRendererServer.start();
        registry.add("app.renderer.url", () -> "http://127.0.0.1:" + stubRendererServer.getAddress().getPort());
    }

    @AfterAll
    static void tearDownStubRenderer() {
        if (stubRendererServer != null) {
            stubRendererServer.stop(0);
            stubRendererServer = null;
        }
    }

    private final ObjectMapper objectMapper = new ObjectMapper();

    private static BrandKitEntity sampleKit(String id) {
        BrandKitEntity entity = new BrandKitEntity();
        entity.setId(id);
        entity.setTenantId(1L);
        entity.setVersion(1);
        entity.setName("Neural Lab");
        entity.setHandle("@neural.lab");
        entity.setInitials("NLAB");
        entity.setLogoDataUrl("data:image/png;base64,iVBORw0KGgo=");
        entity.setAccent("#8b5cf6");
        entity.setSecondaryAccent("#22d3ee");
        entity.setBgHex("#0d0b18");
        entity.setSurfaceHex("#18142b");
        entity.setBgStyle("grid");
        entity.setFontPair("editorial-mono");
        entity.setCtaFooter("Read docs →");
        entity.setDefault(false);
        entity.setCreatedAt(Instant.now());
        entity.setUpdatedAt(Instant.now());
        return entity;
    }

    @Test
    void resolveBrandRenderDataMapsCustomAndDefaultKitsAndLogsOneWarnWhenMissing() {
        BrandKitRepository repo = mock(BrandKitRepository.class);
        BrandKitEntity custom = sampleKit("kit-neural");
        BrandKitEntity builtIn = sampleKit(BrandKitController.DEFAULT_BRAND_KIT_ID);
        when(repo.findByIdAndTenantId("kit-neural", 1L)).thenReturn(Optional.of(custom));
        when(repo.findByIdAndTenantId(BrandKitController.DEFAULT_BRAND_KIT_ID, 1L)).thenReturn(Optional.of(builtIn));
        when(repo.findByIdAndTenantId("deleted-kit", 1L)).thenReturn(Optional.empty());

        RenderingService service = new RenderingService(
                mock(TemplateEngine.class), mock(StorageService.class), null, repo, "", 8081, false);

        BrandThemePayload.ThemeAndBrand mapped = service.resolveBrandRenderData("kit-neural", 1L);
        assertNotNull(mapped);
        assertEquals("#0D0B18", mapped.theme().get("primary"));
        assertEquals("#18142B", mapped.theme().get("secondary"));
        assertEquals("#8B5CF6", mapped.theme().get("accent"));
        assertEquals("#22D3EE", mapped.theme().get("neon"));
        assertEquals("grid", mapped.theme().get("bgStyle"));
        assertEquals("editorial-mono", mapped.theme().get("fontPair"));
        assertEquals("Neural Lab", mapped.brand().get("name"));
        assertEquals("@neural.lab", mapped.brand().get("handle"));
        assertEquals("NLAB", mapped.brand().get("initials"));
        assertEquals("data:image/png;base64,iVBORw0KGgo=", mapped.brand().get("logoDataUrl"));
        assertEquals("Read docs →", mapped.brand().get("ctaFooter"));
        assertEquals(true, mapped.brand().get("isCustom"));

        BrandThemePayload.ThemeAndBrand defaultMapped =
                service.resolveBrandRenderData(BrandKitController.DEFAULT_BRAND_KIT_ID, 1L);
        assertNotNull(defaultMapped);
        assertEquals(false, defaultMapped.brand().get("isCustom"));

        Logger logger = (Logger) LoggerFactory.getLogger(RenderingService.class);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
        try {
            assertNull(service.resolveBrandRenderData("deleted-kit", 1L));
            List<ILoggingEvent> warns = appender.list.stream()
                    .filter(e -> e.getLevel() == Level.WARN && e.getFormattedMessage().contains("deleted-kit"))
                    .toList();
            assertEquals(1, warns.size(), "Expected exactly one WARN naming missing brandKitId");
        } finally {
            logger.detachAppender(appender);
        }
    }

    @Test
    void ssrPreviewsProxyReturns200ForInlineBrandTokensPrecedenceAndBrandKitIdAndSelectsSlideIndex() throws Exception {
        AtomicReference<String> capturedBody = new AtomicReference<>();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/render", exchange -> {
            capturedBody.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] response = """
                    {
                      "html": "<!DOCTYPE html><html><body>SSR OK</body></html>",
                      "slideCount": 1,
                      "slideIds": ["slide-1"],
                      "theme": {
                        "name": "go",
                        "primary": "#111111",
                        "secondary": "#222222",
                        "accent": "#00ADD8",
                        "neon": "#8B5CF6",
                        "bright": "#F8FAFC",
                        "muted": "#94A3B8",
                        "language": "go",
                        "bgStyle": "solid",
                        "fontPair": "system-mono"
                      },
                      "format": "single",
                      "aspectRatio": "4:5",
                      "width": 1080,
                      "height": 1350
                    }
                    """.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, response.length);
            exchange.getResponseBody().write(response);
            exchange.close();
        });
        server.start();

        try {
            String baseUrl = "http://127.0.0.1:" + server.getAddress().getPort();
            BrandKitRepository repo = mock(BrandKitRepository.class);
            when(repo.findByIdAndTenantId("kit-neural", 1L)).thenReturn(Optional.of(sampleKit("kit-neural")));

            RenderingService renderingService = new RenderingService(
                    mock(TemplateEngine.class), mock(StorageService.class), null, repo, baseUrl, 8081, false);
            MockMvc mockMvc = MockMvcBuilders.standaloneSetup(new StudioPreviewController(renderingService)).build();

            // brandTokens takes precedence over brandKitId and slideIndex picks slide 1 (0-based)
            mockMvc.perform(post("/api/v1/carousels/ssr-previews")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "topic": "Go Channels",
                                      "format": "single",
                                      "aspectRatio": "4:5",
                                      "slideIndex": 1,
                                      "brandKitId": "kit-neural",
                                      "brandTokens": {
                                        "handle": "@inline_override",
                                        "bgHex": "#111111",
                                        "surfaceHex": "#222222",
                                        "accent": "#00ADD8",
                                        "secondaryAccent": "#8B5CF6",
                                        "bgStyle": "solid",
                                        "fontPair": "system-mono",
                                        "ctaFooter": "Save Now",
                                        "isCustom": true
                                      },
                                      "slides": [
                                        { "type": "PAIN_CURE", "headline": "Slide Zero" },
                                        { "type": "DEEP_DIVE_GRID", "headline": "Slide One" }
                                      ]
                                    }
                                    """))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.html", containsString("SSR OK")))
                    .andExpect(jsonPath("$.format").value("single"))
                    .andExpect(jsonPath("$.aspectRatio").value("4:5"));

            JsonNode forwarded1 = objectMapper.readTree(capturedBody.get());
            assertEquals("@inline_override", forwarded1.path("brand").path("handle").asText());
            assertEquals("solid", forwarded1.path("brand").path("bgStyle").asText());
            assertEquals(1, forwarded1.path("slides").size());
            assertEquals("Slide One", forwarded1.path("slides").get(0).path("headline").asText());

            // Persisted brandKitId with legacy slide1..slide5
            mockMvc.perform(post("/api/v1/carousels/ssr-previews")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "topic": "spf13/cobra",
                                      "brandKitId": "kit-neural",
                                      "slide1": { "bigTitle": "Cobra" }
                                    }
                                    """))
                    .andExpect(status().isOk());

            JsonNode forwarded2 = objectMapper.readTree(capturedBody.get());
            assertEquals("@neural.lab", forwarded2.path("brand").path("handle").asText());
            assertEquals("grid", forwarded2.path("theme").path("bgStyle").asText());
            assertEquals("editorial-mono", forwarded2.path("theme").path("fontPair").asText());
            assertTrue(forwarded2.path("brand").path("isCustom").asBoolean());
            assertFalse(forwarded2.path("slide1").isMissingNode());
        } finally {
            server.stop(0);
        }
    }

    @Test
    void ssrPreviewsReturns400OnInvalidRequestsAnd503WhenRendererUnconfiguredOrUnreachable() throws Exception {
        RenderingService unconfigured = new RenderingService(
                mock(TemplateEngine.class), mock(StorageService.class), null, null, "", 8081, false);
        MockMvc mockMvc = MockMvcBuilders.standaloneSetup(new StudioPreviewController(unconfigured)).build();

        // Reject pdf and reel formats with 400
        mockMvc.perform(post("/api/v1/carousels/ssr-previews")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"format\":\"pdf\",\"slide1\":{\"bigTitle\":\"No\"}}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").isNotEmpty());

        mockMvc.perform(post("/api/v1/carousels/ssr-previews")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"format\":\"reel\",\"slide1\":{\"bigTitle\":\"No\"}}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").isNotEmpty());

        // Reject empty slides
        mockMvc.perform(post("/api/v1/carousels/ssr-previews")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"format\":\"carousel\",\"slides\":[]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").isNotEmpty());

        // Reject GIF logo in inline brandTokens
        mockMvc.perform(post("/api/v1/carousels/ssr-previews")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "slide1": { "bigTitle": "Bad Logo" },
                                  "brandTokens": {
                                    "logoDataUrl": "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
                                  }
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("logoDataUrl")));

        // Reject initials > 4 chars
        mockMvc.perform(post("/api/v1/carousels/ssr-previews")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "slide1": { "bigTitle": "Bad Initials" },
                                  "brandTokens": { "initials": "ABCDE" }
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("initials")));

        // Reject null slide item when single/story slideIndex is provided
        mockMvc.perform(post("/api/v1/carousels/ssr-previews")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"format\":\"single\",\"slideIndex\":0,\"slides\":[null]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("JSON object")));

        // Unconfigured renderer -> 503
        mockMvc.perform(post("/api/v1/carousels/ssr-previews")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"format\":\"carousel\",\"slide1\":{\"bigTitle\":\"Down\"}}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.error").isNotEmpty());

        // Unreachable renderer port -> 503
        HttpServer closed = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        int closedPort = closed.getAddress().getPort();
        closed.stop(0);

        RenderingService unreachable = new RenderingService(
                mock(TemplateEngine.class), mock(StorageService.class), null, null,
                "http://127.0.0.1:" + closedPort, 8081, false);
        MockMvc downMvc = MockMvcBuilders.standaloneSetup(new StudioPreviewController(unreachable)).build();
        downMvc.perform(post("/api/v1/carousels/ssr-previews")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"format\":\"carousel\",\"slide1\":{\"bigTitle\":\"Down\"}}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.error").isNotEmpty());
    }

    @Test
    void ssrPreviewsWorksThroughFullWebApplicationContext() throws Exception {
        MockMvc fullMvc = MockMvcBuilders.webAppContextSetup(webApplicationContext).build();
        stubCapturedBody.set(null);

        fullMvc.perform(post("/api/v1/carousels/ssr-previews")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "topic": "Full Context SSR",
                                  "format": "carousel",
                                  "slide1": { "bigTitle": "Wired" }
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.html", containsString("WEBAPP SSR OK")))
                .andExpect(jsonPath("$.slideCount").value(1));

        JsonNode forwarded = objectMapper.readTree(stubCapturedBody.get());
        assertEquals("Full Context SSR", forwarded.path("topic").asText());
        assertEquals("Wired", forwarded.path("slide1").path("bigTitle").asText());
    }
}
