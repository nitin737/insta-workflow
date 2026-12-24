package com.instaworkflow.resumeapi.service.strategy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.resumeapi.compiler.TypstCompiler;
import com.instaworkflow.resumeapi.model.EngineType;
import com.instaworkflow.resumeapi.template.TemplateProvider;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class TypstRendererStrategyTest {

    private final ObjectMapper objectMapper = new ObjectMapper();
    private TemplateProvider templateProvider;
    private TypstCompiler typstCompiler;
    private TypstRendererStrategy strategy;

    @BeforeEach
    void setUp() {
        templateProvider = mock(TemplateProvider.class);
        typstCompiler = mock(TypstCompiler.class);
        strategy = new TypstRendererStrategy(templateProvider, typstCompiler, objectMapper);
    }

    @Test
    void supportsOnlyTypstEngine() {
        assertTrue(strategy.supports(EngineType.TYPST));
        assertFalse(strategy.supports(EngineType.HTML));
        assertFalse(strategy.supports(EngineType.LATEX));
        assertFalse(strategy.supports(EngineType.CHROMIUM));
    }

    @Test
    void renderLoadsTypstTemplateAndDelegatesToCompiler() throws Exception {
        JsonNode data = objectMapper.readTree("{\"basics\":{\"name\":\"Grace Hopper\"}}");
        Map<String, String> theme = Map.of("primaryColor", "003366");
        String typstTemplate = "#let data = json(\"data.json\")";

        when(templateProvider.getTemplateContent("modern", EngineType.TYPST)).thenReturn(typstTemplate);
        when(typstCompiler.compile(eq(typstTemplate), contains("Grace Hopper"), eq(theme)))
                .thenReturn(new byte[]{1, 2, 3});

        byte[] result = strategy.render("modern", data, theme);

        assertArrayEquals(new byte[]{1, 2, 3}, result);
        verify(templateProvider).getTemplateContent("modern", EngineType.TYPST);
        verify(typstCompiler).compile(eq(typstTemplate), contains("Grace Hopper"), eq(theme));
    }
}
