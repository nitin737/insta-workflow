package com.instaworkflow.resumeapi.template;

import com.instaworkflow.resumeapi.model.EngineType;
import com.instaworkflow.resumeapi.model.TemplateInfo;
import java.util.List;
import java.util.Optional;

public interface TemplateProvider {
    String getTemplateContent(String templateId);
    String getTemplateContent(String templateId, EngineType engineType);
    List<TemplateInfo> listTemplates();
    Optional<TemplateInfo> getTemplate(String templateId);
    boolean exists(String templateId);
}
