package com.instaworkflow.api.service;

import java.util.regex.Pattern;

public final class SecretRedactor {

    private static final Pattern ACCESS_TOKEN_PATTERN = Pattern.compile("access_token=[^&\\s\"']+");
    private static final String REDACTED_REPLACEMENT = "access_token=[REDACTED]";

    private SecretRedactor() {}

    public static String redact(String input) {
        if (input == null) {
            return null;
        }
        return ACCESS_TOKEN_PATTERN.matcher(input).replaceAll(REDACTED_REPLACEMENT);
    }
}
