package com.instaworkflow.api.controller;

import com.google.genai.errors.ClientException;
import com.instaworkflow.api.service.GenerationService;
import com.instaworkflow.api.service.SlideAiService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class QuotaErrorHandlingTests {

    private static final String SAMPLE_QUOTA_ERROR = """
            429 . You exceeded your current quota, please check your plan and billing details.
            * Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 20, model: gemini-3.6-flash, description: Generate content requests per day limit exceeded on Free Tier.
            Please retry in 4m11.999381181s.
            """;

    @Autowired
    private WebApplicationContext wac;

    @MockitoBean
    private ChatModel chatModel;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(wac).build();
        when(chatModel.call(any(Prompt.class)))
                .thenThrow(new ClientException(429, "RESOURCE_EXHAUSTED", SAMPLE_QUOTA_ERROR));
    }

    @Test
    void getCarouselJsonReturns429WithStructuredQuotaDetails() throws Exception {
        mockMvc.perform(get("/api/v1/carousels/json")
                        .param("topic", "spring-boot-virtual-threads")
                        .param("deckFormat", "TUTORIAL"))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string("Retry-After", "252"))
                .andExpect(jsonPath("$.code").value("AI_QUOTA_EXCEEDED"))
                .andExpect(jsonPath("$.model").value("gemini-3.6-flash"))
                .andExpect(jsonPath("$.limit").value(20))
                .andExpect(jsonPath("$.retryIn").value("4m 12s"))
                .andExpect(jsonPath("$.retryAfterSeconds").value(252))
                .andExpect(jsonPath("$.error").value(
                        "Gemini API quota exceeded for model gemini-3.6-flash (limit: 20). Please retry in 4m 12s."));
    }

    @Test
    void syncGenerateReturns429WithStructuredQuotaDetails() throws Exception {
        mockMvc.perform(post("/api/v1/carousels")
                        .param("sync", "true")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "topic": "spring-boot-virtual-threads",
                                  "pillar": "Java",
                                  "tone": "educational",
                                  "deckFormat": "TUTORIAL",
                                  "slideCount": 4
                                }
                                """))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string("Retry-After", "252"))
                .andExpect(jsonPath("$.code").value("AI_QUOTA_EXCEEDED"))
                .andExpect(jsonPath("$.model").value("gemini-3.6-flash"))
                .andExpect(jsonPath("$.limit").value(20))
                .andExpect(jsonPath("$.retryIn").value("4m 12s"));
    }

    @Test
    void slideRevisionsReturns429WithStructuredQuotaDetails() throws Exception {
        mockMvc.perform(post("/api/v1/carousels/slide-revisions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "mode": "SHORTEN",
                                  "topic": "Go Concurrency",
                                  "slide": {
                                    "type": "HOOK_STAT",
                                    "headline": "Goroutines are cheap",
                                    "stat": "2KB",
                                    "statLabel": "initial stack"
                                  }
                                }
                                """))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string("Retry-After", "252"))
                .andExpect(jsonPath("$.code").value("AI_QUOTA_EXCEEDED"))
                .andExpect(jsonPath("$.model").value("gemini-3.6-flash"))
                .andExpect(jsonPath("$.limit").value(20))
                .andExpect(jsonPath("$.retryIn").value("4m 12s"));
    }
}
