package com.instaworkflow.api.dto;

import java.util.Locale;

public enum MediaFormat {
    CAROUSEL,
    SINGLE_IMAGE,
    STORY,
    REEL;

    public static MediaFormat parseOrDefaultForE02(String raw) {
        if (raw == null || raw.isBlank()) {
            return CAROUSEL;
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        for (MediaFormat format : values()) {
            if (format.name().equals(normalized)) {
                if (format != CAROUSEL) {
                    throw new IllegalArgumentException(
                            "Media format '" + format.name() + "' is not supported yet; only 'CAROUSEL' is supported.");
                }
                return format;
            }
        }
        throw new IllegalArgumentException(
                "Invalid 'mediaFormat' value '" + raw.trim() + "'. Supported value: CAROUSEL.");
    }

    public static String defaultIfNull(String raw) {
        if (raw == null || raw.isBlank()) {
            return CAROUSEL.name();
        }
        return raw.trim();
    }
}
