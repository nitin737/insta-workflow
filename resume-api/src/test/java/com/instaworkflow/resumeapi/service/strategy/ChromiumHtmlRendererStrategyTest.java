package com.instaworkflow.resumeapi.service.strategy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.resumeapi.compiler.GotenbergPdfRenderer;
import com.instaworkflow.resumeapi.config.ResumeThymeleafConfig;
import com.instaworkflow.resumeapi.model.EngineType;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.thymeleaf.spring6.SpringTemplateEngine;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class ChromiumHtmlRendererStrategyTest {

    private final ObjectMapper objectMapper = new ObjectMapper();
    private GotenbergPdfRenderer gotenbergPdfRenderer;
    private ChromiumHtmlRendererStrategy strategy;

    @BeforeEach
    void setUp() {
        SpringTemplateEngine html5Engine = new ResumeThymeleafConfig().resumeHtml5TemplateEngine();
        gotenbergPdfRenderer = mock(GotenbergPdfRenderer.class);
        strategy = new ChromiumHtmlRendererStrategy(html5Engine, gotenbergPdfRenderer, objectMapper);
    }

    @Test
    void supportsOnlyChromiumEngine() {
        assertTrue(strategy.supports(EngineType.CHROMIUM));
        assertFalse(strategy.supports(EngineType.HTML));
        assertFalse(strategy.supports(EngineType.LATEX));
        assertFalse(strategy.supports(EngineType.TYPST));
    }

    @Test
    void rendersModernAndCorporateHtml5Templates() throws Exception {
        JsonNode data = objectMapper.readTree("""
                {
                  "basics": {
                    "name": "Ada Lovelace",
                    "title": "Software Architect",
                    "email": "ada@example.com",
                    "summary": "Pioneer of analytical computing."
                  },
                  "skills": { "Languages": "Java, Python" },
                  "experience": [{
                    "company": "Analytical Engines",
                    "title": "Lead Engineer",
                    "date": "2022 - Present",
                    "highlights": ["Designed first algorithm"]
                  }],
                  "education": [{
                    "institution": "University of London",
                    "degree": "B.Sc. Mathematics"
                  }]
                }
                """);

        Map<String, String> theme = Map.of("primaryColor", "1d4ed8", "pageSize", "A4");

        String modernHtml = strategy.renderHtml("modern", data, theme);
        assertTrue(modernHtml.contains("Ada Lovelace"));
        assertTrue(modernHtml.contains("Software Architect"));
        assertTrue(modernHtml.contains("#1d4ed8"));

        String corporateHtml = strategy.renderHtml("corporate", data, theme);
        assertTrue(corporateHtml.contains("Ada Lovelace"));
        assertTrue(corporateHtml.contains("layout-grid"));

        for (String id : new String[]{"executive", "minimal", "creative", "tech"}) {
            String html = strategy.renderHtml(id, data, theme);
            assertTrue(html.contains("Ada Lovelace"), "Template missing name: " + id);
            assertTrue(html.contains("Software Architect"), "Template missing title: " + id);
            assertTrue(html.contains("#1d4ed8"), "Template missing theme primaryColor: " + id);
        }
    }

    @Test
    void renderDelegatesHtmlToGotenbergPdfRenderer() throws Exception {
        JsonNode data = objectMapper.readTree("{\"basics\":{\"name\":\"Ada\"}}");
        Map<String, String> theme = Map.of("pageSize", "LETTER");
        when(gotenbergPdfRenderer.render(anyString(), eq(theme))).thenReturn(new byte[]{10, 20, 30});

        byte[] pdf = strategy.render("modern", data, theme);

        assertArrayEquals(new byte[]{10, 20, 30}, pdf);
        verify(gotenbergPdfRenderer).render(contains("Ada"), anyMap());
    }
}
