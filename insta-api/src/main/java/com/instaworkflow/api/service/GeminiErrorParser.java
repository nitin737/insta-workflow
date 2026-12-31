package com.instaworkflow.api.service;

import com.google.genai.errors.ApiException;

import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Extracts structured quota/rate-limit metadata from Google GenAI 429 exceptions.
 */
public final class GeminiErrorParser {

    private static final int MAX_CAUSE_DEPTH = 10;

    private static final Pattern MODEL_PATTERN = Pattern.compile("(?i)\\bmodel:\\s*([A-Za-z0-9._-]+)");
    private static final Pattern LIMIT_PATTERN = Pattern.compile("(?i)\\blimit:\\s*(\\d+)");
    private static final Pattern METRIC_PATTERN = Pattern.compile("(?i)\\bmetric:\\s*([^\\s,;]+)");
    private static final Pattern RETRY_IN_PATTERN = Pattern.compile(
            "(?i)Please retry in\\s+(?:(\\d+)h)?(?:(\\d+)m)?(?:(\\d+(?:\\.\\d+)?)s)");

    private GeminiErrorParser() {}

    public static Optional<AiQuotaExceededException> parseQuotaExceeded(Throwable throwable) {
        if (throwable == null) {
            return Optional.empty();
        }
        if (throwable instanceof AiQuotaExceededException existing) {
            return Optional.of(existing);
        }

        Throwable current = throwable;
        for (int depth = 0; current != null && depth < MAX_CAUSE_DEPTH; depth++, current = current.getCause()) {
            if (current instanceof AiQuotaExceededException existing) {
                return Optional.of(existing);
            }
            if (current instanceof ApiException apiEx && apiEx.code() == 429) {
                return Optional.of(buildFromMessage(apiEx.getMessage(), throwable));
            }
            String message = current.getMessage();
            if (isQuotaMessage(message)) {
                return Optional.of(buildFromMessage(message, throwable));
            }
        }
        return Optional.empty();
    }

    private static boolean isQuotaMessage(String message) {
        if (message == null || message.isBlank()) {
            return false;
        }
        return (message.contains("429") && message.toLowerCase().contains("quota"))
                || message.contains("RESOURCE_EXHAUSTED")
                || message.contains("Quota exceeded for metric")
                || message.contains("exceeded your current quota");
    }

    private static AiQuotaExceededException buildFromMessage(String rawMessage, Throwable rootCause) {
        String safeRaw = rawMessage != null ? SecretRedactor.redact(rawMessage) : "";

        String model = extractFirstGroup(MODEL_PATTERN, safeRaw);
        Integer limit = parseLimit(extractFirstGroup(LIMIT_PATTERN, safeRaw));
        String metric = extractFirstGroup(METRIC_PATTERN, safeRaw);
        RetryDuration retry = parseRetryDuration(safeRaw);

        String formattedMessage = formatUserMessage(model, limit, retry != null ? retry.formatted() : null);
        return new AiQuotaExceededException(
                formattedMessage,
                rootCause,
                model,
                limit,
                metric,
                retry != null ? retry.formatted() : null,
                retry != null ? retry.totalSeconds() : null);
    }

    private static String extractFirstGroup(Pattern pattern, String input) {
        Matcher matcher = pattern.matcher(input);
        if (!matcher.find()) {
            return null;
        }
        String value = matcher.group(1);
        return (value != null && !value.isBlank()) ? value.trim() : null;
    }

    private static Integer parseLimit(String rawLimit) {
        if (rawLimit == null) {
            return null;
        }
        try {
            return Integer.parseInt(rawLimit);
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    private static RetryDuration parseRetryDuration(String input) {
        Matcher matcher = RETRY_IN_PATTERN.matcher(input);
        if (!matcher.find()) {
            return null;
        }
        long hours = matcher.group(1) != null ? Long.parseLong(matcher.group(1)) : 0L;
        long minutes = matcher.group(2) != null ? Long.parseLong(matcher.group(2)) : 0L;
        double secondsDouble = matcher.group(3) != null ? Double.parseDouble(matcher.group(3)) : 0.0d;
        long roundedSeconds = (long) Math.ceil(secondsDouble);

        long totalSeconds = (hours * 3600L) + (minutes * 60L) + roundedSeconds;
        if (totalSeconds <= 0L) {
            return new RetryDuration("1s", 1L);
        }

        long normHours = totalSeconds / 3600L;
        long remAfterHours = totalSeconds % 3600L;
        long normMinutes = remAfterHours / 60L;
        long normSeconds = remAfterHours % 60L;

        StringBuilder sb = new StringBuilder();
        if (normHours > 0L) {
            sb.append(normHours).append('h');
        }
        if (normMinutes > 0L) {
            if (!sb.isEmpty()) sb.append(' ');
            sb.append(normMinutes).append('m');
        }
        if (normSeconds > 0L || sb.isEmpty()) {
            if (!sb.isEmpty()) sb.append(' ');
            sb.append(normSeconds).append('s');
        }
        return new RetryDuration(sb.toString(), totalSeconds);
    }

    private static String formatUserMessage(String model, Integer limit, String retryIn) {
        StringBuilder sb = new StringBuilder("Gemini API quota exceeded");
        if (model != null && !model.isBlank()) {
            sb.append(" for model ").append(model);
        }
        if (limit != null) {
            sb.append(" (limit: ").append(limit).append(')');
        }
        sb.append('.');
        if (retryIn != null && !retryIn.isBlank()) {
            sb.append(" Please retry in ").append(retryIn).append('.');
        }
        return sb.toString();
    }

    private record RetryDuration(String formatted, long totalSeconds) {}
}
