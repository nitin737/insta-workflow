package com.instaworkflow.resumeapi.template;

import com.instaworkflow.resumeapi.exception.TemplateNotFoundException;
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

    private static final java.util.regex.Pattern SAFE_TEMPLATE_ID = java.util.regex.Pattern.compile("^[a-zA-Z0-9_-]{1,64}$");

    @Value("${resume.template.base-path:classpath:templates/}")
    private String basePath;

    private final ObjectMapper objectMapper;
    private final PathMatchingResourcePatternResolver resolver = new PathMatchingResourcePatternResolver();

    public ClasspathTemplateProvider(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    private String validateTemplateId(String templateId) {
        if (templateId == null || !SAFE_TEMPLATE_ID.matcher(templateId).matches()) {
            throw new TemplateNotFoundException("Invalid template id: " + templateId);
        }
        return templateId;
    }

    @Override
    public String getTemplateContent(String templateId) {
        String safeId = validateTemplateId(templateId);
        try {
            Resource resource = resolver.getResource(basePath + safeId + "/template.tex");
            if (!resource.exists()) {
                throw new TemplateNotFoundException("Template not found: " + safeId);
            }
            try (var in = resource.getInputStream()) {
                return new String(in.readAllBytes(), StandardCharsets.UTF_8);
            }
        } catch (IOException e) {
            throw new TemplateNotFoundException("Error reading template: " + safeId);
        }
    }

    @Override
    public List<TemplateInfo> listTemplates() {
        List<TemplateInfo> templates = new ArrayList<>();
        try {
            Resource[] resources = resolver.getResources(basePath + "*/metadata.json");
            for (Resource resource : resources) {
                try (var in = resource.getInputStream()) {
                    TemplateInfo info = objectMapper.readValue(in, TemplateInfo.class);
                    templates.add(info);
                }
            }
        } catch (IOException e) {
            log.warn("Failed to read template metadata resources", e);
        }
        return templates;
    }

    @Override
    public Optional<TemplateInfo> getTemplate(String templateId) {
        if (templateId == null || !SAFE_TEMPLATE_ID.matcher(templateId).matches()) {
            return Optional.empty();
        }
        try {
            Resource resource = resolver.getResource(basePath + templateId + "/metadata.json");
            if (!resource.exists()) {
                return Optional.empty();
            }
            try (var in = resource.getInputStream()) {
                return Optional.of(objectMapper.readValue(in, TemplateInfo.class));
            }
        } catch (IOException e) {
            log.warn("Failed to read metadata for template '{}'", templateId, e);
            return Optional.empty();
        }
    }

    @Override
    public boolean exists(String templateId) {
        if (templateId == null || !SAFE_TEMPLATE_ID.matcher(templateId).matches()) {
            return false;
        }
        return resolver.getResource(basePath + templateId + "/metadata.json").exists();
    }
}
