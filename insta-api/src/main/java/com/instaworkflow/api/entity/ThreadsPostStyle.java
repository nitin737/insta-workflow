package com.instaworkflow.api.entity;

import java.util.Locale;

public enum ThreadsPostStyle {
    HOT_TAKE,
    TIP,
    MINI_STORY,
    QUESTION,
    LIST_SHORT,
    REPO_NOTE;

    public static ThreadsPostStyle parse(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new IllegalArgumentException(
                    "'postStyle' is required. Supported values: HOT_TAKE, TIP, MINI_STORY, QUESTION, LIST_SHORT, REPO_NOTE.");
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        for (ThreadsPostStyle style : values()) {
            if (style.name().equals(normalized)) {
                return style;
            }
        }
        throw new IllegalArgumentException(
                "Invalid 'postStyle' value '" + raw.trim()
                        + "'. Supported values: HOT_TAKE, TIP, MINI_STORY, QUESTION, LIST_SHORT, REPO_NOTE.");
    }

    public boolean usesGitHubGrounding() {
        return this == REPO_NOTE;
    }
}
