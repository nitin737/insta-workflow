package com.instaworkflow.api.dto;

import java.util.Locale;

public enum MediaFormat {
    CAROUSEL,
    SINGLE_IMAGE,
    STORY,
    REEL;

    public static final String ASPECT_1_1 = "1:1";
    public static final String ASPECT_4_5 = "4:5";
    public static final String ASPECT_9_16 = "9:16";

    public static MediaFormat parseOrDefault(String raw) {
        if (raw == null || raw.isBlank()) {
            return CAROUSEL;
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        for (MediaFormat format : values()) {
            if (format.name().equals(normalized)) {
                return format;
            }
        }
        throw new IllegalArgumentException(
                "Invalid 'mediaFormat' value '" + raw.trim() + "'. Supported values: CAROUSEL, SINGLE_IMAGE, STORY, REEL.");
    }

    public static String resolveAspectRatio(MediaFormat format, String rawAspectRatio) {
        MediaFormat effectiveFormat = format != null ? format : CAROUSEL;
        String trimmed = rawAspectRatio == null ? "" : rawAspectRatio.trim();

        return switch (effectiveFormat) {
            case CAROUSEL -> {
                if (trimmed.isEmpty()) {
                    yield null;
                }
                throw new IllegalArgumentException(
                        "Invalid 'aspectRatio' value '" + trimmed
                                + "' for CAROUSEL. Aspect ratio presets are only supported for SINGLE_IMAGE and STORY.");
            }
            case SINGLE_IMAGE -> {
                if (trimmed.isEmpty()) {
                    yield ASPECT_4_5;
                }
                if (ASPECT_1_1.equals(trimmed) || ASPECT_4_5.equals(trimmed)) {
                    yield trimmed;
                }
                throw new IllegalArgumentException(
                        "Invalid 'aspectRatio' value '" + trimmed + "' for SINGLE_IMAGE. Supported values: 1:1, 4:5.");
            }
            case STORY -> {
                if (trimmed.isEmpty()) {
                    yield ASPECT_9_16;
                }
                if (ASPECT_9_16.equals(trimmed)) {
                    yield ASPECT_9_16;
                }
                throw new IllegalArgumentException(
                        "Invalid 'aspectRatio' value '" + trimmed + "' for STORY. Supported value: 9:16.");
            }
            case REEL -> {
                if (trimmed.isEmpty()) {
                    yield ASPECT_9_16;
                }
                if (ASPECT_9_16.equals(trimmed)) {
                    yield ASPECT_9_16;
                }
                throw new IllegalArgumentException(
                        "Invalid 'aspectRatio' value '" + trimmed + "' for REEL. Supported value: 9:16.");
            }
        };
    }

    public static int[] dimensionsForAspectRatio(String aspectRatio) {
        if (aspectRatio == null || aspectRatio.isBlank() || ASPECT_1_1.equals(aspectRatio.trim())) {
            return new int[]{1080, 1080};
        }
        return switch (aspectRatio.trim()) {
            case ASPECT_4_5 -> new int[]{1080, 1350};
            case ASPECT_9_16 -> new int[]{1080, 1920};
            default -> throw new IllegalArgumentException(
                    "Unsupported 'aspectRatio' value '" + aspectRatio.trim() + "'. Supported values: 1:1, 4:5, 9:16.");
        };
    }

    public boolean isStaticSingleFrame() {
        return this == SINGLE_IMAGE || this == STORY;
    }

    public boolean isReel() {
        return this == REEL;
    }

    public String rendererFormat() {
        return switch (this) {
            case SINGLE_IMAGE -> "single";
            case STORY -> "story";
            case REEL -> "reel";
            case CAROUSEL -> "carousel";
        };
    }

    public static String defaultIfNull(String raw) {
        if (raw == null || raw.isBlank()) {
            return CAROUSEL.name();
        }
        return raw.trim();
    }
}
