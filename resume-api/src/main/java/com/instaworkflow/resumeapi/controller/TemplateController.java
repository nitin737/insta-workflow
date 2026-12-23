package com.instaworkflow.resumeapi.controller;

import com.instaworkflow.resumeapi.exception.TemplateNotFoundException;
import com.instaworkflow.resumeapi.model.TemplateInfo;
import com.instaworkflow.resumeapi.template.TemplateProvider;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/templates")
@Tag(name = "Templates API", description = "Endpoints for discovering available resume templates")
public class TemplateController {

    private final TemplateProvider templateProvider;

    public TemplateController(TemplateProvider templateProvider) {
        this.templateProvider = templateProvider;
    }

    @GetMapping
    @Operation(summary = "List templates", description = "Lists all available resume templates with metadata")
    public List<TemplateInfo> listTemplates() {
        return templateProvider.listTemplates();
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get template metadata", description = "Retrieves metadata for a specific template by ID")
    public TemplateInfo getTemplate(@PathVariable String id) {
        return templateProvider.getTemplate(id)
                .orElseThrow(() -> new TemplateNotFoundException("Template not found: " + id));
    }
}
