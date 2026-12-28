package com.instaworkflow.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.Locale;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class AiReelCapabilityControllerTests {
    @Autowired
    private WebApplicationContext wac;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(wac).build();
    }

    @Test
    void returnsVersionedCatalogAndDeterministicTopicFixture() throws Exception {
        mvc.perform(get("/api/v1/ai-reels/capabilities"))
                .andExpect(status().isOk());

        String request = """
                {"configuration":{
                  "creationMode":"TOPIC_TO_REEL","fixtureId":"topic.educational.v1",
                  "generationMode":"IMAGE_MOTION_MVP","durationSeconds":15,"aspectRatio":"9:16",
                  "resolution":"1080x1920","fps":30,"visualStyle":"educational","sceneCount":3,
                  "transition":"cut","cameraMotion":"none","narration":"disabled","subtitles":"disabled"
                }}
                """;
        MvcResult first = mvc.perform(post("/api/v1/ai-reels/fixtures/resolve")
                        .contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isOk()).andReturn();
        MvcResult second = mvc.perform(post("/api/v1/ai-reels/fixtures/resolve")
                        .contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isOk()).andReturn();

        assertThat(first.getResponse().getContentAsString())
                .isEqualTo(second.getResponse().getContentAsString());
        JsonNode body = objectMapper.readTree(first.getResponse().getContentAsString());
        assertThat(body.get("catalogVersion").textValue()).isEqualTo("local-ai-reel-1");
        assertThat(body.get("storyboard").get("fixtureId").textValue()).isEqualTo("topic.educational.v1");
    }

    @Test
    void rejectsUnsupportedCapabilityAndMissingFixture() throws Exception {
        String unsupported = """
                {"configuration":{
                  "creationMode":"TOPIC_TO_REEL","fixtureId":"topic.educational.v1",
                  "generationMode":"TEXT_TO_VIDEO","durationSeconds":15,"aspectRatio":"9:16",
                  "resolution":"1080x1920","fps":30,"visualStyle":"educational","sceneCount":3,
                  "transition":"cut","cameraMotion":"none","narration":"disabled","subtitles":"disabled"
                }}
                """;
        mvc.perform(post("/api/v1/ai-reels/fixtures/resolve")
                        .contentType(MediaType.APPLICATION_JSON).content(unsupported))
                .andExpect(status().isUnprocessableEntity());

        String missing = """
                {"configuration":{
                  "creationMode":"SCRIPT_TO_REEL","fixtureId":"missing.fixture",
                  "generationMode":"IMAGE_MOTION_MVP","durationSeconds":15,"aspectRatio":"9:16",
                  "resolution":"1080x1920","fps":30,"visualStyle":"educational","sceneCount":3,
                  "transition":"cut","cameraMotion":"none","narration":"disabled","subtitles":"disabled"
                }}
                """;
        MvcResult result = mvc.perform(post("/api/v1/ai-reels/fixtures/resolve")
                        .contentType(MediaType.APPLICATION_JSON).content(missing))
                .andExpect(status().isUnprocessableEntity()).andReturn();
        assertThat(objectMapper.readTree(result.getResponse().getContentAsString()).get("code").textValue())
                .isEqualTo("FIXTURE_NOT_FOUND");
    }

    @Test
    void assetFallbackPrecedenceUsesCatalogSupportedSources() throws Exception {
        MvcResult fallback = mvc.perform(get("/api/v1/ai-reels/assets/resolve")
                        .param("assetId", "missing-bundled-image"))
                .andExpect(status().isOk()).andReturn();
        JsonNode fallbackJson = objectMapper.readTree(fallback.getResponse().getContentAsString());
        assertThat(fallbackJson.get("asset").get("source").textValue()).isEqualTo("deterministic_background");

        MvcResult html = mvc.perform(get("/api/v1/ai-reels/assets/resolve")
                        .param("assetId", "unknown"))
                .andExpect(status().isOk()).andReturn();
        assertThat(objectMapper.readTree(html.getResponse().getContentAsString()).get("asset").get("source").textValue())
                .isEqualTo("html_scene");
    }

    @Test
    void localMediaAdaptersResolveSupportedNarrationSubtitlesAndLicensedMusic() throws Exception {
        mvc.perform(get("/api/v1/ai-reels/media/narration").param("mode", "silent"))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/ai-reels/media/narration")
                        .param("mode", "bundled").param("trackId", "local-narration-1"))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/ai-reels/media/subtitles").param("presetId", "clean-default"))
                .andExpect(status().isOk());
        MvcResult music = mvc.perform(get("/api/v1/ai-reels/media/music").param("trackId", "local-licensed-1"))
                .andExpect(status().isOk()).andReturn();
        assertThat(objectMapper.readTree(music.getResponse().getContentAsString()).get("music").get("license").textValue())
                .isEqualTo("CC0-1.0");
    }

    @Test
    void unsupportedTtsAndExhaustedAssetFallbackReturnStructuredFailures() throws Exception {
        mvc.perform(get("/api/v1/ai-reels/media/narration").param("mode", "tts"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("MEDIA_UNAVAILABLE"));
        mvc.perform(get("/api/v1/ai-reels/assets/resolve").param("assetId", "exhausted"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("ASSET_STAGE_FAILED"));
    }

    @Test
    void rejectsNestedNullConfigurationAsStructuredBadRequest() throws Exception {
        mvc.perform(post("/api/v1/ai-reels/fixtures/resolve")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"configuration":null}
                                """))
                .andExpect(status().isUnprocessableEntity());
    }

    @Test
    void resolvesLowercaseFixtureUnderTurkishDefaultLocale() throws Exception {
        Locale originalLocale = Locale.getDefault();
        try {
            Locale.setDefault(Locale.forLanguageTag("tr-TR"));
            String request = """
                    {"configuration":{
                      "creationMode":"script_to_reel","fixtureId":"script.educational.v1",
                      "generationMode":"image_motion_mvp","durationSeconds":15,"aspectRatio":"9:16",
                      "resolution":"1080x1920","fps":30,"visualStyle":"educational","sceneCount":3,
                      "transition":"cut","cameraMotion":"none","narration":"disabled","subtitles":"disabled"
                    }}
                    """;
            MvcResult result = mvc.perform(post("/api/v1/ai-reels/fixtures/resolve")
                            .contentType(MediaType.APPLICATION_JSON).content(request))
                    .andExpect(status().isOk()).andReturn();
            assertThat(objectMapper.readTree(result.getResponse().getContentAsString())
                    .get("storyboard").get("fixtureId").textValue())
                    .isEqualTo("script.educational.v1");
        } finally {
            Locale.setDefault(originalLocale);
        }
    }
}
