package com.instaworkflow.api;

import com.instaworkflow.api.controller.SlideAiController;
import com.instaworkflow.api.dto.SlideBlock;
import com.instaworkflow.api.service.CodeValidationService;
import com.instaworkflow.api.service.SlideAiService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.notNullValue;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class SlideAiEndpointsTests {

    private ChatModel chatModel;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        chatModel = mock(ChatModel.class);
        SlideAiService service = new SlideAiService(chatModel, new CodeValidationService());
        mockMvc = MockMvcBuilders.standaloneSetup(new SlideAiController(service)).build();
    }

    private static ChatResponse chatResponse(String text) {
        return new ChatResponse(List.of(new Generation(new AssistantMessage(text))));
    }

    @Test
    void slideRevisions_matchingStepCodeWithFences_sanitizesAndReturnsWarnings() throws Exception {
        String llmJson = """
                {
                  "slide": {
                    "type": "STEP_CODE",
                    "stepNumber": 2,
                    "headline": "Add HTTP Timeout",
                    "instruction": "Bound every outbound request with a concrete timeout.",
                    "code": "```go\\nclient := &http.Client{Timeout: 5 * time.Second\\n```",
                    "language": "go",
                    "note": "Avoid http.DefaultClient in production."
                  }
                }
                """;
        when(chatModel.call(any(Prompt.class))).thenReturn(chatResponse(llmJson));

        String requestBody = """
                {
                  "mode": "SHORTEN",
                  "topic": "Go HTTP Best Practices",
                  "pillar": "Go Bites",
                  "tone": "practical",
                  "instruction": "Make the code shorter and punchier",
                  "neighborContext": {
                    "prevHeadline": "Why Requests Hang",
                    "nextHeadline": "Use Context Deadlines"
                  },
                  "slide": {
                    "type": "STEP_CODE",
                    "stepNumber": 2,
                    "headline": "Configure Explicit Client Timeouts",
                    "instruction": "Always configure a timeout on your HTTP client so requests never hang forever.",
                    "code": "client := &http.Client{Timeout: 5 * time.Second}",
                    "language": "go",
                    "note": "Default client has zero timeout."
                  }
                }
                """;

        mockMvc.perform(post("/api/v1/carousels/slide-revisions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slide.type", is("STEP_CODE")))
                .andExpect(jsonPath("$.slide.stepNumber", is(2)))
                .andExpect(jsonPath("$.slide.headline", is("Add HTTP Timeout")))
                .andExpect(jsonPath("$.slide.code", is("client := &http.Client{Timeout: 5 * time.Second")))
                .andExpect(jsonPath("$.warnings", hasSize(1)));

        ArgumentCaptor<Prompt> promptCaptor = ArgumentCaptor.forClass(Prompt.class);
        verify(chatModel, times(1)).call(promptCaptor.capture());
        String sentPrompt = promptCaptor.getValue().getContents();
        assertTrue(sentPrompt.contains("\"type\":\"STEP_CODE\""),
                "Expected serialized Current Slide JSON to include @JsonTypeInfo discriminator");
    }

    @Test
    void slideRevisions_typeMismatchOnceThenMatches_succeedsOnSecondAttempt() throws Exception {
        String wrongTypeJson = """
                {
                  "slide": {
                    "type": "HOOK_STAT",
                    "variant": "stat",
                    "kicker": "SPEED",
                    "value": "10x",
                    "headline": "Wrong type returned"
                  }
                }
                """;
        String matchingJson = """
                {
                  "slide": {
                    "type": "PAIN_CURE",
                    "headline": "Stop Hanging Requests",
                    "pain": "Unbounded HTTP calls leak goroutines.",
                    "cure": "Set explicit client timeouts.",
                    "features": ["Predictable latency", "Bounded memory"]
                  }
                }
                """;
        when(chatModel.call(any(Prompt.class)))
                .thenReturn(chatResponse(wrongTypeJson))
                .thenReturn(chatResponse(matchingJson));

        String requestBody = """
                {
                  "mode": "REGENERATE",
                  "topic": "Go Timeouts",
                  "slide": {
                    "type": "PAIN_CURE",
                    "headline": "Old Headline",
                    "pain": "Old pain",
                    "cure": "Old cure",
                    "features": ["Old"]
                  }
                }
                """;

        mockMvc.perform(post("/api/v1/carousels/slide-revisions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slide.type", is("PAIN_CURE")))
                .andExpect(jsonPath("$.slide.headline", is("Stop Hanging Requests")));

        ArgumentCaptor<Prompt> promptCaptor = ArgumentCaptor.forClass(Prompt.class);
        verify(chatModel, times(2)).call(promptCaptor.capture());
        assertTrue(promptCaptor.getAllValues().get(1).getContents().contains("RETRY CORRECTION"));
        assertTrue(promptCaptor.getAllValues().get(1).getContents().contains("PAIN_CURE"));
    }

    @Test
    void slideRevisions_typeMismatchTwice_retriesOnceThenReturns502() throws Exception {
        String wrongTypeJson = """
                {
                  "slide": {
                    "type": "HOOK_STAT",
                    "variant": "stat",
                    "kicker": "SPEED",
                    "value": "5x",
                    "headline": "Switched archetype"
                  }
                }
                """;
        when(chatModel.call(any(Prompt.class))).thenReturn(chatResponse(wrongTypeJson));

        String requestBody = """
                {
                  "mode": "REGENERATE",
                  "topic": "Go Channels",
                  "slide": {
                    "type": "VS_TABLE",
                    "headline": "Buffered vs Unbuffered",
                    "optionALabel": "Buffered",
                    "optionBLabel": "Unbuffered",
                    "rows": [{"criterion": "Blocking", "optionA": "When full", "optionB": "Always", "winner": "TIE"}]
                  }
                }
                """;

        mockMvc.perform(post("/api/v1/carousels/slide-revisions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestBody))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.error", notNullValue()));

        verify(chatModel, times(2)).call(any(Prompt.class));
    }

    @Test
    void slideRevisions_malformedJsonTwice_returns502AfterSingleRetry() throws Exception {
        when(chatModel.call(any(Prompt.class))).thenReturn(chatResponse("not valid json"));

        String requestBody = """
                {
                  "mode": "SHORTEN",
                  "topic": "Go Interfaces",
                  "slide": {
                    "type": "HOOK_STAT",
                    "variant": "stat",
                    "value": "99%",
                    "headline": "Interfaces stay tiny."
                  }
                }
                """;

        mockMvc.perform(post("/api/v1/carousels/slide-revisions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestBody))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.error", notNullValue()));

        verify(chatModel, times(2)).call(any(Prompt.class));
    }

    @Test
    void slideRevisions_validationErrors_return400WithoutCallingLlm() throws Exception {
        String topic201 = "a".repeat(201);
        String instruction401 = "b".repeat(401);
        String neighbor141 = "c".repeat(141);

        List<String> invalidBodies = List.of(
                """
                {"mode":"DELETE","topic":"Go","slide":{"type":"HOOK_STAT","variant":"stat","value":"1x","headline":"H"}}
                """,
                "{\"mode\":\"REGENERATE\",\"topic\":\"" + topic201 + "\",\"slide\":{\"type\":\"HOOK_STAT\",\"variant\":\"stat\",\"value\":\"1x\",\"headline\":\"H\"}}",
                "{\"mode\":\"REGENERATE\",\"topic\":\"Go\",\"instruction\":\"" + instruction401 + "\",\"slide\":{\"type\":\"HOOK_STAT\",\"variant\":\"stat\",\"value\":\"1x\",\"headline\":\"H\"}}",
                "{\"mode\":\"REGENERATE\",\"topic\":\"Go\",\"neighborContext\":{\"prevHeadline\":\"" + neighbor141 + "\"},\"slide\":{\"type\":\"HOOK_STAT\",\"variant\":\"stat\",\"value\":\"1x\",\"headline\":\"H\"}}",
                """
                {"mode":"REGENERATE","topic":"Go","slide":{"type":"UNKNOWN_BLOCK","headline":"H"}}
                """,
                """
                {"mode":"REGENERATE","topic":"Go","slide":{"headline":"Missing type"}}
                """,
                """
                {"mode":"REGENERATE","topic":"   ","slide":{"type":"HOOK_STAT","variant":"stat","value":"1x","headline":"H"}}
                """,
                ""
        );

        for (String body : invalidBodies) {
            mockMvc.perform(post("/api/v1/carousels/slide-revisions")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(body))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.error", notNullValue()));
        }

        verifyNoInteractions(chatModel);
    }

    @Test
    void captionVariants_validSixSlideDeck_returnsExactThreeVariantsWithNormalizedHashtags() throws Exception {
        String llmJson = """
                {
                  "variants": [
                    {
                      "angle": "Bold Claim",
                      "hook": "Your Go HTTP client is probably leaking goroutines.",
                      "caption": "Your Go HTTP client is probably leaking goroutines. Set timeouts and drain bodies. Which mistake burned you first?",
                      "hashtags": ["#golang", "backend", "Backend", "http", "systems", "devtools"]
                    },
                    {
                      "angle": "Practical Breakdown",
                      "hook": "3 defaults to change before shipping any Go service.",
                      "caption": "3 defaults to change before shipping any Go service: client timeouts, context deadlines, and idle pool limits. Save this checklist!",
                      "hashtags": ["golang", "go", "api", "performance", "cloud"]
                    },
                    {
                      "angle": "Lesson Learned",
                      "hook": "One missing Timeout took down our checkout API.",
                      "caption": "One missing Timeout took down our checkout API for 18 minutes. Here is the 3-line fix we use everywhere now. Ever hit this?",
                      "hashtags": ["golang", "sre", "devops", "engineering", "reliability", "coding", "tips"]
                    }
                  ]
                }
                """;
        when(chatModel.call(any(Prompt.class))).thenReturn(chatResponse(llmJson));

        String requestBody = """
                {
                  "topic": "Go HTTP Timeouts",
                  "pillar": "Go Bites",
                  "tone": "practical",
                  "currentCaption": "Short draft caption.",
                  "slides": [
                    {"type": "HOOK_STAT", "variant": "stat", "value": "0s", "headline": "Default Go HTTP timeout is infinite."},
                    {"type": "PAIN_CURE", "headline": "Hanging Calls Exhaust Pools", "pain": "Blocked workers", "cure": "Bound every call", "features": ["Safe"]},
                    {"type": "STEP_CODE", "stepNumber": 1, "headline": "Set Client Timeout", "instruction": "Pass Timeout.", "code": "c := &http.Client{}", "language": "go"},
                    {"type": "VS_TABLE", "headline": "Client vs Context", "optionALabel": "Client", "optionBLabel": "Context", "rows": [{"criterion": "Scope", "optionA": "Whole call", "optionB": "Per request", "winner": "TIE"}]},
                    {"type": "DEEP_DIVE_GRID", "headline": "Key Rules", "points": [{"title": "Drain Body", "desc": "Reuse connections"}]},
                    {"type": "QUICKSTART_CTA", "headline": "Save This Checklist", "quickstart": "go test ./...", "minimalSetup": "", "language": "bash", "resources": [], "ctas": []}
                  ]
                }
                """;

        mockMvc.perform(post("/api/v1/carousels/caption-variants")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.variants", hasSize(3)))
                .andExpect(jsonPath("$.variants[0].angle", is("Bold Claim")))
                .andExpect(jsonPath("$.variants[0].hashtags", hasSize(5)))
                .andExpect(jsonPath("$.variants[0].hashtags[0]", is("golang")))
                .andExpect(jsonPath("$.variants[1].hashtags", hasSize(5)))
                .andExpect(jsonPath("$.variants[2].hashtags", hasSize(7)));

        ArgumentCaptor<Prompt> captor = ArgumentCaptor.forClass(Prompt.class);
        verify(chatModel, times(1)).call(captor.capture());
        String sentPrompt = captor.getValue().getContents();
        assertTrue(sentPrompt.contains("Default Go HTTP timeout is infinite."));
        assertTrue(sentPrompt.contains("Short draft caption."));
        assertFalse(sentPrompt.contains("c := &http.Client{}")); // code omitted from compact summary
    }

    @Test
    void captionVariants_wrongCountTwice_returns502AfterSingleRetry() throws Exception {
        String onlyTwo = """
                {
                  "variants": [
                    {"angle": "A", "hook": "H1", "caption": "C1", "hashtags": ["a","b","c","d","e"]},
                    {"angle": "B", "hook": "H2", "caption": "C2", "hashtags": ["a","b","c","d","e"]}
                  ]
                }
                """;
        when(chatModel.call(any(Prompt.class))).thenReturn(chatResponse(onlyTwo));

        String requestBody = """
                {
                  "topic": "Go Testing",
                  "slides": [{"type": "HOOK_STAT", "variant": "stat", "value": "100%", "headline": "Table-driven tests."}]
                }
                """;

        mockMvc.perform(post("/api/v1/carousels/caption-variants")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestBody))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.error", notNullValue()));

        verify(chatModel, times(2)).call(any(Prompt.class));
    }

    @Test
    void captionVariants_validationErrors_return400WithoutCallingLlm() throws Exception {
        String caption2201 = "x".repeat(2201);
        List<String> invalidBodies = List.of(
                """
                {"topic":"Go","slides":[]}
                """,
                """
                {"topic":"","slides":[{"type":"HOOK_STAT","variant":"stat","value":"1x","headline":"H"}]}
                """,
                "{\"topic\":\"Go\",\"currentCaption\":\"" + caption2201 + "\",\"slides\":[{\"type\":\"HOOK_STAT\",\"variant\":\"stat\",\"value\":\"1x\",\"headline\":\"H\"}]}",
                """
                {"topic":"Go","slides":[{"type":"BAD_TYPE","headline":"H"}]}
                """
        );

        for (String body : invalidBodies) {
            mockMvc.perform(post("/api/v1/carousels/caption-variants")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(body))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.error", notNullValue()));
        }

        verifyNoInteractions(chatModel);
    }

    @Test
    void slideRevisions_vsTableWithEmptyRowsTwice_retriesOnceThenReturns502() throws Exception {
        String emptyRowsJson = """
                {
                  "slide": {
                    "type": "VS_TABLE",
                    "headline": "REST vs gRPC",
                    "optionALabel": "REST",
                    "optionBLabel": "gRPC",
                    "rows": []
                  }
                }
                """;
        when(chatModel.call(any(Prompt.class))).thenReturn(chatResponse(emptyRowsJson));

        String requestBody = """
                {
                  "mode": "REGENERATE",
                  "topic": "REST vs gRPC",
                  "slide": {
                    "type": "VS_TABLE",
                    "headline": "REST vs gRPC",
                    "optionALabel": "REST",
                    "optionBLabel": "gRPC",
                    "rows": [{"criterion": "Payload", "optionA": "JSON", "optionB": "Protobuf", "winner": "B"}]
                  }
                }
                """;

        mockMvc.perform(post("/api/v1/carousels/slide-revisions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestBody))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.error", notNullValue()));

        verify(chatModel, times(2)).call(any(Prompt.class));
    }

    @Test
    void slideRevisions_diagramWithInvalidNodeTwice_retriesOnceThenReturns502() throws Exception {
        String badNodeJson = """
                {
                  "slide": {
                    "type": "DIAGRAM",
                    "headline": "Flow",
                    "nodes": [{"id": " ", "label": "API", "sublabel": "", "kind": "client"}],
                    "edges": [],
                    "caption": "Caption"
                  }
                }
                """;
        when(chatModel.call(any(Prompt.class))).thenReturn(chatResponse(badNodeJson));

        String requestBody = """
                {
                  "mode": "SHORTEN",
                  "topic": "Request Flow",
                  "slide": {
                    "type": "DIAGRAM",
                    "headline": "Flow",
                    "nodes": [{"id": "api", "label": "API", "sublabel": "", "kind": "client"}],
                    "edges": [],
                    "caption": "Caption"
                  }
                }
                """;

        mockMvc.perform(post("/api/v1/carousels/slide-revisions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestBody))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.error", notNullValue()));

        verify(chatModel, times(2)).call(any(Prompt.class));
    }

    @Test
    void slideRevisions_oversizedStepCodePromptSummary_isCappedUnder2500Chars() {
        String longText = "word ".repeat(150); // 750 chars per slide
        List<SlideBlock> tenSlides = java.util.Collections.nCopies(
                10,
                new SlideBlock.PainCureSlide(longText, longText, longText, List.of(), null));

        // Use reflection? Better: keep package-private helper accessible via direct test helper?
        // Actually SlideAiService is in another package, so verify via mocked ChatModel prompt capture instead.
        String validThree = """
                {
                  "variants": [
                    {"angle": "A", "hook": "H1", "caption": "C1", "hashtags": ["go","api","dev","ops","tips"]},
                    {"angle": "B", "hook": "H2", "caption": "C2", "hashtags": ["go","api","dev","ops","tips"]},
                    {"angle": "C", "hook": "H3", "caption": "C3", "hashtags": ["go","api","dev","ops","tips"]}
                  ]
                }
                """;
        when(chatModel.call(any(Prompt.class))).thenReturn(chatResponse(validThree));

        SlideAiService service = new SlideAiService(chatModel, new CodeValidationService());
        service.generateCaptionVariants(new SlideAiService.CaptionVariantsInput(
                "Cap Test", "Go Bites", "educational", tenSlides, null));

        ArgumentCaptor<Prompt> captor = ArgumentCaptor.forClass(Prompt.class);
        verify(chatModel, times(1)).call(captor.capture());
        String promptText = captor.getValue().getContents();
        int start = promptText.indexOf("Deck Slide Summary:");
        int end = promptText.indexOf("Current Caption (optional reference):");
        assertTrue(start >= 0 && end > start);
        String summarySection = promptText
                .substring(start + "Deck Slide Summary:".length(), end)
                .replace("\r\n", "\n")
                .trim();
        assertTrue(summarySection.length() <= SlideAiService.MAX_SLIDES_SUMMARY_CHARS,
                "Expected summary <= 2500 chars, got " + summarySection.length());
        assertTrue(summarySection.length() >= SlideAiService.MAX_SLIDES_SUMMARY_CHARS - 20,
                "Expected summary truncated near 2500 chars, got " + summarySection.length());
    }
}
