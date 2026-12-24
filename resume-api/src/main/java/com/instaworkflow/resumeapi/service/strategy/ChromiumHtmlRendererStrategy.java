package com.instaworkflow.resumeapi.service.strategy;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.resumeapi.compiler.GotenbergPdfRenderer;
import com.instaworkflow.resumeapi.model.EngineType;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;
import org.thymeleaf.context.Context;
import org.thymeleaf.spring6.SpringTemplateEngine;

import java.util.Collections;
import java.util.Map;

@Component
public class ChromiumHtmlRendererStrategy implements ResumeRendererStrategy {

    private static final Logger log = LoggerFactory.getLogger(ChromiumHtmlRendererStrategy.class);

    private final SpringTemplateEngine html5TemplateEngine;
    private final GotenbergPdfRenderer gotenbergPdfRenderer;
    private final ObjectMapper objectMapper;

    public ChromiumHtmlRendererStrategy(
            @Qualifier("resumeHtml5TemplateEngine") SpringTemplateEngine html5TemplateEngine,
            GotenbergPdfRenderer gotenbergPdfRenderer,
            ObjectMapper objectMapper) {
        this.html5TemplateEngine = html5TemplateEngine;
        this.gotenbergPdfRenderer = gotenbergPdfRenderer;
        this.objectMapper = objectMapper;
    }

    @Override
    public boolean supports(EngineType engineType) {
        return EngineType.CHROMIUM == engineType;
    }

    @Override
    public byte[] render(String templateId, JsonNode data, Map<String, String> theme) {
        String html = renderHtml(templateId, data, theme);
        return gotenbergPdfRenderer.render(html, theme);
    }

    @Override
    public String renderHtml(String templateId, JsonNode data, Map<String, String> theme) {
        Map<String, Object> variables = objectMapper.convertValue(data, new TypeReference<>() {});
        Context ctx = new Context();
        ctx.setVariables(variables);
        ctx.setVariable("theme", theme != null ? theme : Collections.emptyMap());

        String templatePath = templateId + "/template-html5";
        log.debug("Rendering HTML5 template '{}'", templatePath);
        return html5TemplateEngine.process(templatePath, ctx);
    }
}
