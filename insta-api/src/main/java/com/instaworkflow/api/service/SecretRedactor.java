package com.instaworkflow.api.service;

import java.util.regex.Pattern;

public final class SecretRedactor {

    private static final Pattern ACCESS_TOKEN_QUERY_PATTERN =
            Pattern.compile("(?i)access_token=[^&\\s\"']+");
    private static final Pattern ACCESS_TOKEN_ENCODED_PATTERN =
            Pattern.compile("(?i)access_token%3D[^&%\\s\"']+");
    private static final Pattern ACCESS_TOKEN_JSON_PATTERN =
            Pattern.compile("(?i)(\"(?:access_token|accessToken)\"\\s*:\\s*\")[^\"]+(\")");
    private static final Pattern BEARER_TOKEN_PATTERN =
            Pattern.compile("(?i)\\b(bearer\\s+)[A-Za-z0-9._\\-~+/]+=*");
    private static final Pattern META_TOKEN_PREFIX_PATTERN =
            Pattern.compile("(?:EAA|IGQ|IGAA)[A-Za-z0-9_-]{16,}");

    private static final String REDACTED = "[REDACTED]";

    private SecretRedactor() {}

    public static String redact(String input) {
        if (input == null) {
            return null;
        }
        String sanitized = ACCESS_TOKEN_QUERY_PATTERN.matcher(input)
                .replaceAll("access_token=" + REDACTED);
        sanitized = ACCESS_TOKEN_ENCODED_PATTERN.matcher(sanitized)
                .replaceAll("access_token%3D" + REDACTED);
        sanitized = ACCESS_TOKEN_JSON_PATTERN.matcher(sanitized)
                .replaceAll("$1" + REDACTED + "$2");
        sanitized = BEARER_TOKEN_PATTERN.matcher(sanitized)
                .replaceAll("$1" + REDACTED);
        sanitized = META_TOKEN_PREFIX_PATTERN.matcher(sanitized)
                .replaceAll(REDACTED);
        return sanitized;
    }
}
