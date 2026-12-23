package com.instaworkflow.resumeapi.model;

import java.util.Collections;
import java.util.Map;

public record GenerateFromSavedRequest(
    String templateId,
    EngineType engine,
    Map<String, String> theme
) {
    public GenerateFromSavedRequest {
        if (theme == null) {
            theme = Collections.emptyMap();
        }
    }
}
