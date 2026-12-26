package com.instaworkflow.api.dto;

import java.util.Arrays;
import java.util.Locale;
import java.util.stream.Collectors;

public enum DeckFormat {
    REPO_CARD_LEGACY("prompts/carousel-generation-prompt.st"),
    TUTORIAL("prompts/deck-tutorial-prompt.st"),
    COMPARISON("prompts/deck-comparison-prompt.st"),
    DIAGRAM_EXPLAINER("prompts/deck-diagram-explainer-prompt.st"),
    LISTICLE("prompts/deck-listicle-prompt.st");

    public static final int DEFAULT_NON_REPO_SLIDE_COUNT = 6;
    public static final int MIN_SLIDE_COUNT = 3;
    public static final int MAX_SLIDE_COUNT = 10;

    private final String promptPath;

    DeckFormat(String promptPath) {
        this.promptPath = promptPath;
    }

    public String promptPath() {
        return promptPath;
    }

    public boolean isLegacy() {
        return this == REPO_CARD_LEGACY;
    }

    public boolean isNonRepo() {
        return this != REPO_CARD_LEGACY;
    }

    public static DeckFormat parseOrDefault(String raw) {
        if (raw == null || raw.isBlank()) {
            return REPO_CARD_LEGACY;
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        for (DeckFormat format : values()) {
            if (format.name().equals(normalized)) {
                return format;
            }
        }
        String supported = Arrays.stream(values())
                .map(Enum::name)
                .collect(Collectors.joining(", "));
        throw new IllegalArgumentException(
                "Invalid 'deckFormat' value '" + raw.trim() + "'. Supported values: " + supported + ".");
    }

    public static int resolveSlideCount(DeckFormat format, Integer slideCount) {
        DeckFormat effective = format != null ? format : REPO_CARD_LEGACY;
        if (effective.isLegacy()) {
            return 5;
        }
        if (slideCount == null) {
            return DEFAULT_NON_REPO_SLIDE_COUNT;
        }
        if (slideCount < MIN_SLIDE_COUNT || slideCount > MAX_SLIDE_COUNT) {
            throw new IllegalArgumentException(
                    "Invalid 'slideCount' value " + slideCount + " for deckFormat " + effective.name()
                            + ". Must be between " + MIN_SLIDE_COUNT + " and " + MAX_SLIDE_COUNT + ".");
        }
        return slideCount;
    }
}
