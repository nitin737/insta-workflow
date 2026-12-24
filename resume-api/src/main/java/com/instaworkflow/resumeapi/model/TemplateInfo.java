package com.instaworkflow.resumeapi.model;

import java.util.List;

public record TemplateInfo(
    String id,
    String name,
    String description,
    String thumbnailUrl,
    String category,
    List<String> supportedEngines,
    List<String> supportedThemeKeys
) {
    public TemplateInfo {
        if (supportedEngines == null) {
            supportedEngines = List.of();
        }
        if (supportedThemeKeys == null) {
            supportedThemeKeys = List.of();
        }
    }

    public TemplateInfo(String id, String name, String description) {
        this(id, name, description, null, null, List.of(), List.of());
    }
}
