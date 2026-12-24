package com.instaworkflow.resumeapi.template;

import com.instaworkflow.resumeapi.exception.TemplateNotFoundException;
import com.instaworkflow.resumeapi.model.EngineType;
import com.instaworkflow.resumeapi.model.TemplateInfo;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Service
public class ClasspathTemplateProvider implements TemplateProvider {

    private static final Logger log = LoggerFactory.getLogger(ClasspathTemplateProvider.class);

    @Value("${resume.template.base-path:classpath:templates/}")
    private String basePath;

    private final ObjectMapper objectMapper;

    public ClasspathTemplateProvider(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @Override
    public String getTemplateContent(String templateId) {
        return getTemplateContent(templateId, EngineType.LATEX);
    }

    @Override
    public String getTemplateContent(String templateId, EngineType engineType) {
        String filename = switch (engineType != null ? engineType : EngineType.LATEX) {
            case HTML -> "template.html";
            case CHROMIUM -> "template-html5.html";
            case LATEX -> "template.tex";
            case TYPST -> "template.typ";
        };
        try {
            PathMatchingResourcePatternResolver resolver = new PathMatchingResourcePatternResolver();
            Resource resource = resolver.getResource(basePath + templateId + "/" + filename);
            if (!resource.exists()) {
                throw new TemplateNotFoundException("Template not found: " + templateId + " (" + filename + ")");
            }
            return new String(resource.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new TemplateNotFoundException("Error reading template: " + templateId + " (" + filename + ")");
        }
    }

    @Override
    public List<TemplateInfo> listTemplates() {
        List<TemplateInfo> templates = new ArrayList<>();
        try {
            PathMatchingResourcePatternResolver resolver = new PathMatchingResourcePatternResolver();
            Resource[] resources = resolver.getResources(basePath + "*/metadata.json");
            for (Resource resource : resources) {
                TemplateInfo info = objectMapper.readValue(resource.getInputStream(), TemplateInfo.class);
                templates.add(info);
            }
        } catch (IOException e) {
            log.warn("Failed to read template metadata resources", e);
        }
        return templates;
    }

    @Override
    public Optional<TemplateInfo> getTemplate(String templateId) {
        try {
            PathMatchingResourcePatternResolver resolver = new PathMatchingResourcePatternResolver();
            Resource resource = resolver.getResource(basePath + templateId + "/metadata.json");
            if (!resource.exists()) {
                return Optional.empty();
            }
            return Optional.of(objectMapper.readValue(resource.getInputStream(), TemplateInfo.class));
        } catch (IOException e) {
            log.warn("Failed to read metadata for template '{}'", templateId, e);
            return Optional.empty();
        }
    }

    @Override
    public boolean exists(String templateId) {
        PathMatchingResourcePatternResolver resolver = new PathMatchingResourcePatternResolver();
        return resolver.getResource(basePath + templateId + "/metadata.json").exists();
    }
}
