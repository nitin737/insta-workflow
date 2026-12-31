package com.instaworkflow.api;

import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.List;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.notNullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class SlideAiWebAppTests {

    @Autowired
    private WebApplicationContext webApplicationContext;

    @MockitoBean
    private ChatModel chatModel;

    private MockMvc mockMvc() {
        return MockMvcBuilders.webAppContextSetup(webApplicationContext).build();
    }

    private static ChatResponse chatResponse(String text) {
        return new ChatResponse(List.of(new Generation(new AssistantMessage(text))));
    }

    @Test
    void fullWebAppContext_serializesPolymorphicSlideRevisionAndCaptionVariants() throws Exception {
        reset(chatModel);
        MockMvc mvc = mockMvc();

        when(chatModel.call(any(Prompt.class))).thenReturn(chatResponse("""
                {
                  "slide": {
                    "type": "STEP_CODE",
                    "stepNumber": 1,
                    "headline": "Bound Client Timeout",
                    "instruction": "Pass an explicit Timeout.",
                    "code": "c := &http.Client{Timeout: 5 * time.Second}",
                    "language": "go",
                    "note": "Avoid DefaultClient."
                  }
                }
                """));

        mvc.perform(post("/api/v1/carousels/slide-revisions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "mode": "SHORTEN",
                                  "topic": "Go HTTP Timeouts",
                                  "slide": {
                                    "type": "STEP_CODE",
                                    "stepNumber": 1,
                                    "headline": "Old Headline",
                                    "instruction": "Old instruction",
                                    "code": "c := &http.Client{}",
                                    "language": "go"
                                  }
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slide.type", is("STEP_CODE")))
                .andExpect(jsonPath("$.slide.headline", is("Bound Client Timeout")))
                .andExpect(jsonPath("$.warnings", hasSize(0)));

        when(chatModel.call(any(Prompt.class))).thenReturn(chatResponse("""
                {
                  "variants": [
                    {"angle": "Bold Claim", "hook": "H1", "caption": "C1", "hashtags": ["go","api","dev","ops","tips"]},
                    {"angle": "Practical", "hook": "H2", "caption": "C2", "hashtags": ["go","api","dev","ops","tips"]},
                    {"angle": "Lesson", "hook": "H3", "caption": "C3", "hashtags": ["go","api","dev","ops","tips"]}
                  ]
                }
                """));

        mvc.perform(post("/api/v1/carousels/caption-variants")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "topic": "Go HTTP Timeouts",
                                  "slides": [{"type": "HOOK_STAT", "variant": "stat", "value": "0s", "headline": "Default timeout is infinite."}]
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.variants", hasSize(3)))
                .andExpect(jsonPath("$.variants[0].angle", is("Bold Claim")));

        reset(chatModel);
        mvc.perform(post("/api/v1/carousels/slide-revisions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"mode":"INVALID","topic":"Go","slide":{"type":"HOOK_STAT","variant":"stat","value":"1x","headline":"H"}}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", notNullValue()));
        verifyNoInteractions(chatModel);

        when(chatModel.call(any(Prompt.class))).thenReturn(chatResponse("""
                {"slide":{"type":"HOOK_STAT","variant":"stat","value":"1x","headline":"Mismatch"}}
                """));
        mvc.perform(post("/api/v1/carousels/slide-revisions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"mode":"REGENERATE","topic":"Go","slide":{"type":"PAIN_CURE","headline":"H","pain":"P","cure":"C","features":[]}}
                                """))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.error", notNullValue()));
    }
}
