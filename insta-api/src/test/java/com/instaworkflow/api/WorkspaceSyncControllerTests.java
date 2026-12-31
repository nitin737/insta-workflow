package com.instaworkflow.api;

import com.instaworkflow.api.repository.BrandKitRepository;
import com.instaworkflow.api.repository.CarouselDraftRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class WorkspaceSyncControllerTests {

    @Autowired
    private WebApplicationContext webApplicationContext;

    @Autowired
    private CarouselDraftRepository draftRepository;

    @Autowired
    private BrandKitRepository brandKitRepository;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        draftRepository.deleteAll();
        brandKitRepository.deleteAll();
        mockMvc = MockMvcBuilders.webAppContextSetup(webApplicationContext).build();
    }

    @Test
    void corsPreflightAllowsDraftsAndBrandKitsFromLocalhostUi() throws Exception {
        mockMvc.perform(options("/api/v1/drafts")
                        .header("Origin", "http://localhost:3000")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "*"));

        mockMvc.perform(options("/api/v1/brand-kits/kit-1")
                        .header("Origin", "http://localhost:3000")
                        .header("Access-Control-Request-Method", "PUT"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "*"));
    }

    @Test
    void draftCrudRoundTripsPayloadAndSupportsIdempotentUpsert() throws Exception {
        String createBody = """
                {
                  "version": 1,
                  "name": "Go Channels Guide",
                  "source": "classic",
                  "topic": "Go Channels",
                  "pillar": "Go Bites",
                  "tone": "educational",
                  "aspectRatio": "4:5",
                  "handle": "@golang_verse",
                  "headerTheme": "classic",
                  "customFileName": "go-channels",
                  "brandKitId": "kit-1",
                  "data": {
                    "topic": "Go Channels",
                    "slides": [{"type": "REPO_HERO", "title": "Channels"}],
                    "extraField": "preserved"
                  },
                  "createdAt": "2026-12-20T10:00:00Z",
                  "updatedAt": "2026-12-20T10:05:00Z"
                }
                """;

        mockMvc.perform(put("/api/v1/drafts/draft-1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("draft-1"))
                .andExpect(jsonPath("$.name").value("Go Channels Guide"))
                .andExpect(jsonPath("$.aspectRatio").value("4:5"))
                .andExpect(jsonPath("$.data.extraField").value("preserved"))
                .andExpect(jsonPath("$.data.slides[0].type").value("REPO_HERO"));

        String updateBody = """
                {
                  "version": 1,
                  "name": "Go Channels Guide v2",
                  "source": "auto",
                  "topic": "Go Channels",
                  "aspectRatio": "1:1",
                  "handle": "@golang_verse",
                  "headerTheme": "cyber",
                  "data": {"topic": "Go Channels v2"},
                  "updatedAt": "2026-12-21T12:00:00Z"
                }
                """;

        mockMvc.perform(put("/api/v1/drafts/draft-1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Go Channels Guide v2"))
                .andExpect(jsonPath("$.createdAt").value("2026-12-20T10:00:00Z"))
                .andExpect(jsonPath("$.updatedAt").value("2026-12-21T12:00:00Z"));

        mockMvc.perform(get("/api/v1/drafts"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id").value("draft-1"));

        mockMvc.perform(get("/api/v1/drafts/draft-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.source").value("auto"));

        mockMvc.perform(delete("/api/v1/drafts/draft-1"))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/v1/drafts/draft-1"))
                .andExpect(status().isNotFound());
    }

    @Test
    void draftRejectsInvalidPayload() throws Exception {
        mockMvc.perform(put("/api/v1/drafts/bad-draft")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"  \",\"source\":\"classic\",\"data\":{}}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("name")));

        mockMvc.perform(put("/api/v1/drafts/bad-draft")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Ok\",\"source\":\"unknown\",\"data\":{}}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("source")));

        mockMvc.perform(put("/api/v1/drafts/bad-draft")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Ok\",\"source\":\"classic\",\"aspectRatio\":\"16:9\",\"data\":{}}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("aspectRatio")));

        mockMvc.perform(put("/api/v1/drafts/bad-draft")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Ok\",\"source\":\"classic\",\"data\":[]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("JSON object")));
    }

    @Test
    void brandKitCrudValidatesColorsLogosAndProtectsBuiltInKit() throws Exception {
        String validKit = """
                {
                  "version": 1,
                  "name": "Neon Rust",
                  "handle": "@rust_systems",
                  "initials": "NR",
                  "logoDataUrl": "data:image/png;base64,iVBORw0KGgo=",
                  "accent": "#ff6b35",
                  "secondaryAccent": "#00add8",
                  "bgHex": "#0b0f19",
                  "surfaceHex": "#1e293b",
                  "bgStyle": "grid",
                  "fontPair": "space-jetbrains",
                  "ctaFooter": "Follow @rust_systems",
                  "isDefault": false,
                  "createdAt": "2026-12-22T09:00:00Z",
                  "updatedAt": "2026-12-22T09:10:00Z"
                }
                """;

        mockMvc.perform(put("/api/v1/brand-kits/kit-rust")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validKit))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("kit-rust"))
                .andExpect(jsonPath("$.accent").value("#FF6B35"))
                .andExpect(jsonPath("$.bgStyle").value("grid"));

        mockMvc.perform(put("/api/v1/brand-kits/kit-svg")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "SVG Kit",
                                  "handle": "@bad",
                                  "logoDataUrl": "data:image/svg+xml;base64,PHN2Zz4="
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("logoDataUrl")));

        mockMvc.perform(put("/api/v1/brand-kits/kit-hex")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Bad Hex",
                                  "handle": "@bad",
                                  "accent": "red"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("#RRGGBB")));

        mockMvc.perform(delete("/api/v1/brand-kits/builtin-go-ai-tech-neon"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("built-in")));

        mockMvc.perform(get("/api/v1/brand-kits"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id").value("kit-rust"));

        mockMvc.perform(delete("/api/v1/brand-kits/kit-rust"))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/v1/brand-kits/kit-rust"))
                .andExpect(status().isNotFound());
    }

    @Test
    void brandKitEnforcesStrictRasterLogoAllowlistByteCapAndFourCharInitials() throws Exception {
        // Reject GIF
        mockMvc.perform(put("/api/v1/brand-kits/kit-gif")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "GIF Kit",
                                  "handle": "@gif",
                                  "logoDataUrl": "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("logoDataUrl")));

        // Reject malformed base64 payload with attribute breakout attempt
        mockMvc.perform(put("/api/v1/brand-kits/kit-xss")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "XSS Kit",
                                  "handle": "@xss",
                                  "logoDataUrl": "data:image/png;base64,abc\\"><script>alert(1)</script>"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("logoDataUrl")));

        // Reject > 512 KB UTF-8 payload
        String oversizedLogo = "data:image/png;base64," + "A".repeat(512 * 1024);
        mockMvc.perform(put("/api/v1/brand-kits/kit-big")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Big\",\"handle\":\"@big\",\"logoDataUrl\":\"" + oversizedLogo + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("logoDataUrl")));

        // Accept valid PNG and cap initials at 4 chars
        mockMvc.perform(put("/api/v1/brand-kits/kit-initials")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Alpha Beta",
                                  "handle": "@alpha",
                                  "initials": "abcdef",
                                  "logoDataUrl": "data:image/png;base64,iVBORw0KGgo="
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.initials").value("ABCD"))
                .andExpect(jsonPath("$.logoDataUrl").value("data:image/png;base64,iVBORw0KGgo="));

        // Reject ctaFooter > 80 chars and accept exactly 80 chars
        String overCtaFooter = "C".repeat(81);
        mockMvc.perform(put("/api/v1/brand-kits/kit-cta-long")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Long CTA\",\"handle\":\"@cta\",\"ctaFooter\":\"" + overCtaFooter + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("ctaFooter")));

        String exactCtaFooter = "D".repeat(80);
        mockMvc.perform(put("/api/v1/brand-kits/kit-cta-ok")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Exact CTA\",\"handle\":\"@cta\",\"ctaFooter\":\"  " + exactCtaFooter + "  \"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ctaFooter").value(exactCtaFooter));
    }

    @Test
    void draftAndBrandKitParseOffsetIsoTimestampsAndFallbackOnBlankOrMalformed() throws Exception {
        mockMvc.perform(put("/api/v1/drafts/draft-tz")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Offset Draft",
                                  "source": "classic",
                                  "data": {},
                                  "createdAt": "2026-12-27T10:00:00+05:30",
                                  "updatedAt": "2026-12-27T10:00:00-04:00"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.createdAt").value("2026-12-27T04:30:00Z"))
                .andExpect(jsonPath("$.updatedAt").value("2026-12-27T14:00:00Z"));

        mockMvc.perform(put("/api/v1/drafts/draft-tz")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Offset Draft Blank Fallback",
                                  "source": "classic",
                                  "data": {},
                                  "createdAt": "   ",
                                  "updatedAt": ""
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.createdAt").value("2026-12-27T04:30:00Z"))
                .andExpect(jsonPath("$.updatedAt").isNotEmpty());

        mockMvc.perform(put("/api/v1/drafts/draft-tz")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Offset Draft Invalid",
                                  "source": "classic",
                                  "data": {},
                                  "createdAt": "   ",
                                  "updatedAt": "not-a-date"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("Invalid 'updatedAt'")));

        mockMvc.perform(put("/api/v1/brand-kits/kit-tz")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Offset Kit",
                                  "handle": "@tz_test",
                                  "createdAt": "2026-12-27T10:00:00+05:30",
                                  "updatedAt": "2026-12-27T15:30:00Z"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.createdAt").value("2026-12-27T04:30:00Z"))
                .andExpect(jsonPath("$.updatedAt").value("2026-12-27T15:30:00Z"));

        mockMvc.perform(put("/api/v1/brand-kits/kit-tz")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Offset Kit Invalid",
                                  "handle": "@tz_test",
                                  "createdAt": "not-a-date",
                                  "updatedAt": "2026-12-27T10:00:00-04:00"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("Invalid 'createdAt'")));
    }
}
