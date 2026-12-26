package com.instaworkflow.resumeapi.service.strategy;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.resumeapi.compiler.TypstCompiler;
import com.instaworkflow.resumeapi.exception.TypstCompilationException;
import com.instaworkflow.resumeapi.model.EngineType;
import com.instaworkflow.resumeapi.template.TemplateProvider;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
public class TypstRendererStrategy implements ResumeRendererStrategy {

    private static final Logger log = LoggerFactory.getLogger(TypstRendererStrategy.class);

    private final TemplateProvider templateProvider;
    private final TypstCompiler typstCompiler;
    private final ObjectMapper objectMapper;

    public TypstRendererStrategy(
            TemplateProvider templateProvider,
            TypstCompiler typstCompiler,
            ObjectMapper objectMapper) {
        this.templateProvider = templateProvider;
        this.typstCompiler = typstCompiler;
        this.objectMapper = objectMapper;
    }

    @Override
    public boolean supports(EngineType engineType) {
        return EngineType.TYPST == engineType;
    }

    @Override
    public byte[] render(String templateId, JsonNode data, Map<String, String> theme) {
        String typstTemplate = templateProvider.getTemplateContent(templateId, EngineType.TYPST);
        try {
            String dataJson = objectMapper.writeValueAsString(data);
            log.debug("Rendering Typst template '{}'", templateId);
            return typstCompiler.compile(typstTemplate, dataJson, theme);
        } catch (JsonProcessingException e) {
            throw new TypstCompilationException("Failed to serialize resume data for Typst: " + e.getMessage(), e);
        }
    }
}
