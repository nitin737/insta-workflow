package com.instaworkflow.api.service;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Structured exception representing an upstream Gemini API HTTP 429 quota/rate-limit error.
 */
public class AiQuotaExceededException extends RuntimeException {

    public static final String ERROR_CODE = "AI_QUOTA_EXCEEDED";

    private final String model;
    private final Integer limit;
    private final String metric;
    private final String retryIn;
    private final Long retryAfterSeconds;

    public AiQuotaExceededException(
            String message,
            Throwable cause,
            String model,
            Integer limit,
            String metric,
            String retryIn,
            Long retryAfterSeconds) {
        super(SecretRedactor.redact(message), cause);
        this.model = SecretRedactor.redact(model);
        this.limit = limit;
        this.metric = SecretRedactor.redact(metric);
        this.retryIn = SecretRedactor.redact(retryIn);
        this.retryAfterSeconds = retryAfterSeconds;
    }

    public String getModel() {
        return model;
    }

    public Integer getLimit() {
        return limit;
    }

    public String getMetric() {
        return metric;
    }

    public String getRetryIn() {
        return retryIn;
    }

    public Long getRetryAfterSeconds() {
        return retryAfterSeconds;
    }

    public Map<String, Object> toResponseBody() {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("error", getMessage() != null ? getMessage() : "Gemini API quota exceeded.");
        body.put("code", ERROR_CODE);
        if (model != null && !model.isBlank()) {
            body.put("model", model);
        }
        if (limit != null) {
            body.put("limit", limit);
        }
        if (metric != null && !metric.isBlank()) {
            body.put("metric", metric);
        }
        if (retryIn != null && !retryIn.isBlank()) {
            body.put("retryIn", retryIn);
        }
        if (retryAfterSeconds != null) {
            body.put("retryAfterSeconds", retryAfterSeconds);
        }
        return Map.copyOf(body);
    }
}
