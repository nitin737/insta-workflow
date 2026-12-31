package com.instaworkflow.api.service;

import com.google.genai.errors.ClientException;
import org.junit.jupiter.api.Test;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class GeminiErrorParserTests {

    private static final String SAMPLE_GENAI_429_MESSAGE = """
            429 . You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/docs/rate-limits. To monitor your current usage, head to: https://aistudio.google.com/rate-limit.

            * Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 20, model: gemini-3.6-flash, description: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits.

            Please retry in 4m11.999381181s.
            """;

    @Test
    void parsesWrappedClientExceptionWithModelLimitAndRetryDuration() {
        ClientException clientEx = new ClientException(429, "RESOURCE_EXHAUSTED", SAMPLE_GENAI_429_MESSAGE);
        RuntimeException wrapped = new RuntimeException("Spring AI call failed", clientEx);

        Optional<AiQuotaExceededException> parsed = GeminiErrorParser.parseQuotaExceeded(wrapped);

        assertTrue(parsed.isPresent());
        AiQuotaExceededException quotaEx = parsed.get();
        assertEquals("gemini-3.6-flash", quotaEx.getModel());
        assertEquals(20, quotaEx.getLimit());
        assertEquals("generativelanguage.googleapis.com/generate_content_free_tier_requests", quotaEx.getMetric());
        assertEquals("4m 12s", quotaEx.getRetryIn());
        assertEquals(252L, quotaEx.getRetryAfterSeconds());
        assertEquals(
                "Gemini API quota exceeded for model gemini-3.6-flash (limit: 20). Please retry in 4m 12s.",
                quotaEx.getMessage());
        assertEquals("AI_QUOTA_EXCEEDED", quotaEx.toResponseBody().get("code"));
    }

    @Test
    void parsesHourAndSubMinuteDurations() {
        ClientException hourEx = new ClientException(
                429, "RESOURCE_EXHAUSTED",
                "Quota exceeded for metric: m1, limit: 100, model: gemini-2.5-pro. Please retry in 1h2m3.4s.");
        AiQuotaExceededException parsedHour = GeminiErrorParser.parseQuotaExceeded(hourEx).orElseThrow();
        assertEquals("1h 2m 4s", parsedHour.getRetryIn());
        assertEquals(3724L, parsedHour.getRetryAfterSeconds());

        ClientException secEx = new ClientException(
                429, "RESOURCE_EXHAUSTED",
                "Quota exceeded for metric: m1, limit: 5, model: gemini-2.5-flash. Please retry in 59.1s.");
        AiQuotaExceededException parsedSec = GeminiErrorParser.parseQuotaExceeded(secEx).orElseThrow();
        assertEquals("1m", parsedSec.getRetryIn());
        assertEquals(60L, parsedSec.getRetryAfterSeconds());
    }

    @Test
    void handlesMissingOptionalFieldsGracefully() {
        ClientException minimal = new ClientException(429, "RESOURCE_EXHAUSTED", "429 Too Many Requests");
        AiQuotaExceededException parsed = GeminiErrorParser.parseQuotaExceeded(minimal).orElseThrow();

        assertNull(parsed.getModel());
        assertNull(parsed.getLimit());
        assertNull(parsed.getRetryIn());
        assertNull(parsed.getRetryAfterSeconds());
        assertEquals("Gemini API quota exceeded.", parsed.getMessage());
    }

    @Test
    void ignoresNonQuotaExceptions() {
        RuntimeException generic = new RuntimeException("Connection timed out");
        assertTrue(GeminiErrorParser.parseQuotaExceeded(generic).isEmpty());

        ClientException badRequest = new ClientException(400, "INVALID_ARGUMENT", "Bad prompt");
        assertTrue(GeminiErrorParser.parseQuotaExceeded(badRequest).isEmpty());
    }
}
