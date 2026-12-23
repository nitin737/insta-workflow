package com.instaworkflow.resumeapi.service.strategy;

import com.instaworkflow.resumeapi.model.EngineType;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.Map;

public interface ResumeRendererStrategy {
    boolean supports(EngineType engineType);
    byte[] render(String templateId, JsonNode data, Map<String, String> theme);

    default String renderHtml(String templateId, JsonNode data, Map<String, String> theme) {
        throw new UnsupportedOperationException("HTML preview is not supported by this rendering strategy");
    }
}
