package com.instaworkflow.api.service;

import java.util.regex.Pattern;

public final class SecretRedactor {

    private static final Pattern ACCESS_TOKEN_QUERY_PATTERN =
            Pattern.compile("(?i)(access_token|api_key|apikey|token|secret|key)=[^&\\s\"']+");
    private static final Pattern ACCESS_TOKEN_ENCODED_PATTERN =
            Pattern.compile("(?i)(access_token|api_key|apikey|token|secret|key)%3D(?:(?!%26)[^&\\s\"'])+");
    private static final Pattern ACCESS_TOKEN_JSON_PATTERN =
            Pattern.compile("(?i)(\\\\?\"(?:access_token|accessToken|api_key|apiKey|client_secret)\\\\?\"\\s*:\\s*\\\\?\")(?:(?!\\\\?\").)+(\\\\?\")");
    private static final Pattern BEARER_TOKEN_PATTERN =
            Pattern.compile("(?i)\\b(bearer\\s+)[A-Za-z0-9._\\-~+/]+=*");
    private static final Pattern META_TOKEN_PREFIX_PATTERN =
            Pattern.compile("(?:EAA|IGQ|IGAA|THAA|THQ)[A-Za-z0-9_-]{16,}");
    private static final Pattern GEMINI_API_KEY_PATTERN =
            Pattern.compile("AIza[0-9A-Za-z_-]{35}");
    private static final Pattern WEBHOOK_URL_SECRET_PATTERN =
            Pattern.compile("(?i)(https?://[^\\s\"']*(?:hooks\\.slack\\.com/services/|discord(?:app)?\\.com/api/webhooks/|api\\.telegram\\.org/bot))[^\\s\"'?#]+");

    private static final String REDACTED = "[REDACTED]";

    private SecretRedactor() {}

    public static String redact(String input) {
        if (input == null) {
            return null;
        }
        String sanitized = WEBHOOK_URL_SECRET_PATTERN.matcher(input)
                .replaceAll("$1" + REDACTED);
        sanitized = ACCESS_TOKEN_QUERY_PATTERN.matcher(sanitized)
                .replaceAll("$1=" + REDACTED);
        sanitized = ACCESS_TOKEN_ENCODED_PATTERN.matcher(sanitized)
                .replaceAll("$1%3D" + REDACTED);
        sanitized = ACCESS_TOKEN_JSON_PATTERN.matcher(sanitized)
                .replaceAll("$1" + REDACTED + "$2");
        sanitized = BEARER_TOKEN_PATTERN.matcher(sanitized)
                .replaceAll("$1" + REDACTED);
        sanitized = META_TOKEN_PREFIX_PATTERN.matcher(sanitized)
                .replaceAll(REDACTED);
        sanitized = GEMINI_API_KEY_PATTERN.matcher(sanitized)
                .replaceAll(REDACTED);
        return sanitized;
    }
}
