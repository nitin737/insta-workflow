package com.instaworkflow.resumeapi.template;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.resumeapi.compiler.FlyingSaucerPdfRenderer;
import com.instaworkflow.resumeapi.config.ResumeThymeleafConfig;
import com.instaworkflow.resumeapi.service.strategy.HtmlRendererStrategy;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.thymeleaf.context.Context;
import org.thymeleaf.spring6.SpringTemplateEngine;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class TemplateRenderingTest {

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final ResumeThymeleafConfig config = new ResumeThymeleafConfig();
    private final SpringTemplateEngine htmlEngine = config.resumeTemplateEngine();
    private final SpringTemplateEngine texEngine = config.resumeTextTemplateEngine();
    private final FlyingSaucerPdfRenderer pdfRenderer = new FlyingSaucerPdfRenderer();
    private final HtmlRendererStrategy htmlStrategy = new HtmlRendererStrategy(htmlEngine, pdfRenderer, objectMapper);
    private final LatexUtils latexUtils = new LatexUtils();

    private static final String FULL_RESUME_JSON = """
            {
              "basics": {
                "name": "Ada Lovelace",
                "title": "Principal Software Engineer",
                "phone": "+1-555-0100",
                "email": "ada@example.com",
                "location": "London, UK",
                "website": "https://ada.dev",
                "linkedin": "https://linkedin.com/in/adalovelace",
                "github": "github.com/adalovelace",
                "summary": "Experienced systems architect specializing in distributed platforms & high-throughput APIs."
              },
              "skills": {
                "Languages": "Java, Python, TypeScript",
                "Cloud": "AWS, Docker, Kubernetes"
              },
              "experience": [
                {
                  "company": "Analytical Engines Ltd",
                  "location": "London, UK",
                  "title": "Staff Software Engineer",
                  "date": "2021 - Present",
                  "highlights": [
                    "Reduced API p99 latency by 45% across 12 microservices.",
                    "Led migration from monolith to event-driven Spring Boot architecture."
                  ]
                }
              ],
              "projects": [
                {
                  "name": "Note G Compiler",
                  "date": "2023",
                  "url": "https://github.com/adalovelace/note-g",
                  "technologies": ["Java 21", "Spring Boot", "PostgreSQL"],
                  "description": "High-performance templating engine for automated PDF generation.",
                  "highlights": ["Processed 50,000+ documents per day with 99.98% uptime."]
                }
              ],
              "education": [
                {
                  "institution": "University of London",
                  "location": "London, UK",
                  "degree": "M.Sc. in Computer Science",
                  "date": "2017 - 2019",
                  "highlights": ["GPA: 3.9/4.0", "Graduated with Distinction"]
                }
              ],
              "certifications": [
                { "name": "AWS Solutions Architect", "issuer": "Amazon Web Services", "date": "2024" }
              ],
              "awards": [
                { "title": "Engineering Excellence Award", "awarder": "Analytical Engines", "date": "2023", "summary": "Top 1% contributor." }
              ],
              "publications": [
                { "name": "Algorithmic Notes", "publisher": "ACM Press", "releaseDate": "2022", "url": "https://example.com/paper", "summary": "Foundational notes on automated computation." }
              ],
              "volunteer": [
                { "organization": "Girls Who Code", "position": "Lead Mentor", "date": "2020 - 2022", "summary": "Mentored 40+ students.", "highlights": ["Organized annual hackathon."] }
              ],
              "languages": [
                { "language": "English", "fluency": "Native" },
                { "language": "French", "fluency": "Professional" }
              ],
              "layout": {
                "pageSize": "A4",
                "density": "compact"
              }
            }
            """;

    private static final String MINIMAL_RESUME_JSON = """
            {
              "basics": {
                "name": "Grace Hopper",
                "title": "Rear Admiral",
                "email": "grace@example.com"
              },
              "experience": [
                {
                  "company": "US Navy",
                  "title": "Computer Scientist",
                  "date": "1943 - 1986"
                }
              ],
              "education": [
                {
                  "institution": "Yale University",
                  "degree": "Ph.D. in Mathematics"
                }
              ]
            }
            """;

    @ParameterizedTest
    @ValueSource(strings = {"modern", "corporate"})
    void rendersFullHtmlAndPdfWithThemeOverrides(String templateId) throws Exception {
        JsonNode data = objectMapper.readTree(FULL_RESUME_JSON);
        Map<String, String> theme = Map.of(
                "primaryColor", "1E293B",
                "accentColor", "#0F4C81",
                "pageSize", "A4"
        );

        String xhtml = htmlStrategy.renderHtml(templateId, data, theme);
        assertTrue(xhtml.contains("Ada Lovelace"));
        assertTrue(xhtml.contains("Note G Compiler"));
        assertTrue(xhtml.contains("Engineering Excellence Award"));
        assertTrue(xhtml.contains("Algorithmic Notes"));
        assertTrue(xhtml.contains("Girls Who Code"));
        assertTrue(xhtml.contains("English"));
        assertTrue(xhtml.contains("#1E293B"));
        assertTrue(xhtml.contains("#0F4C81"));
        assertFalse(xhtml.contains("https://https://"), "Should not duplicate https:// prefix");

        byte[] pdf = pdfRenderer.render(xhtml);
        assertNotNull(pdf);
        assertTrue(pdf.length > 1000, "Generated PDF should be non-trivial");
        assertEquals('%', (char) pdf[0]);
        assertEquals('P', (char) pdf[1]);
        assertEquals('D', (char) pdf[2]);
        assertEquals('F', (char) pdf[3]);
    }

    @ParameterizedTest
    @ValueSource(strings = {"modern", "corporate"})
    void rendersMinimalHtmlAndPdfWithoutNullErrors(String templateId) throws Exception {
        JsonNode data = objectMapper.readTree(MINIMAL_RESUME_JSON);
        byte[] pdf = htmlStrategy.render(templateId, data, Map.of());
        assertNotNull(pdf);
        assertTrue(pdf.length > 500);
    }

    @ParameterizedTest
    @ValueSource(strings = {"modern", "corporate"})
    void rendersFullLatexWithThemeOverrides(String templateId) throws Exception {
        JsonNode data = objectMapper.readTree(FULL_RESUME_JSON);
        @SuppressWarnings("unchecked")
        Map<String, Object> variables = objectMapper.convertValue(data, Map.class);
        variables.put("latexUtils", latexUtils);

        Context ctx = new Context();
        ctx.setVariables(variables);
        ctx.setVariable("theme", Map.of("primaryColor", "#1E293B", "accentColor", "0F4C81", "pageSize", "A4"));

        String tex = texEngine.process(templateId + "/template", ctx);
        assertTrue(tex.contains("a4paper"));
        assertTrue(tex.contains("\\definecolor{primary}{HTML}{1E293B}"));
        assertTrue(tex.contains("\\definecolor{accent}{HTML}{0F4C81}"));
        assertTrue(tex.contains("Note G Compiler"));
        assertTrue(tex.contains("Engineering Excellence Award"));
        assertFalse(tex.contains("https://https://"), "Should not duplicate https:// prefix");
    }

    @Test
    void rendersMinimalLatexWithoutNullErrors() throws Exception {
        JsonNode data = objectMapper.readTree(MINIMAL_RESUME_JSON);
        @SuppressWarnings("unchecked")
        Map<String, Object> variables = objectMapper.convertValue(data, Map.class);
        variables.put("latexUtils", latexUtils);

        Context ctx = new Context();
        ctx.setVariables(variables);
        ctx.setVariable("theme", Map.of());

        String modernTex = texEngine.process("modern/template", ctx);
        String corpTex = texEngine.process("corporate/template", ctx);
        assertTrue(modernTex.contains("Grace Hopper"));
        assertTrue(corpTex.contains("Grace Hopper"));
    }
}
