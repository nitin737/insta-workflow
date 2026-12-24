package com.instaworkflow.resumeapi.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class ResumeExportServiceTest {

    private ResumeExportService exportService;
    private JsonNode sampleResume;

    @BeforeEach
    void setUp() throws Exception {
        ObjectMapper mapper = new ObjectMapper();
        exportService = new ResumeExportService(mapper);
        sampleResume = mapper.readTree("""
            {
              "basics": {
                "name": "Ada Lovelace",
                "title": "Staff Backend Engineer",
                "email": "ada@example.com",
                "phone": "+1-555-0100",
                "github": "https://github.com/ada",
                "summary": "Distributed systems engineer building resilient Java platforms."
              },
              "skills": {
                "Languages": "Java, Python, SQL"
              },
              "experience": [
                {
                  "company": "Analytical Engines",
                  "title": "Senior Engineer",
                  "date": "2022 - Present",
                  "highlights": [
                    "Reduced API latency by 45% across 10M daily requests."
                  ]
                }
              ],
              "education": [
                {
                  "institution": "University of London",
                  "degree": "B.Sc. Mathematics",
                  "date": "2018"
                }
              ]
            }
            """);
    }

    @Test
    void exportsMarkdownFormat() {
        ResumeExportService.ExportResult result = exportService.export(sampleResume, "markdown");
        assertEquals("resume.md", result.filename());
        assertTrue(result.content().contains("# Ada Lovelace"));
        assertTrue(result.content().contains("## Experience"));
        assertTrue(result.content().contains("Reduced API latency by 45%"));
    }

    @Test
    void exportsPlainTextFormat() {
        ResumeExportService.ExportResult result = exportService.export(sampleResume, "text");
        assertEquals("resume.txt", result.filename());
        assertTrue(result.content().contains("ADA LOVELACE"));
        assertTrue(result.content().contains("EXPERIENCE"));
    }

    @Test
    void exportsJsonResumeFormat() {
        ResumeExportService.ExportResult result = exportService.export(sampleResume, "jsonresume");
        assertEquals("resume.json", result.filename());
        assertTrue(result.content().contains("jsonresume/resume-schema"));
        assertTrue(result.content().contains("\"work\""));
        assertTrue(result.content().contains("\"label\" : \"Staff Backend Engineer\""));
    }

    @Test
    void rejectsUnsupportedFormat() {
        assertThrows(IllegalArgumentException.class, () -> exportService.export(sampleResume, "xml"));
    }
}
