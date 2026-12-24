package com.instaworkflow.resumeapi.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class ResumeAnalysisServiceTest {

    private final ObjectMapper mapper = new ObjectMapper();
    private final ResumeAnalysisService service = new ResumeAnalysisService();

    @Test
    void computesHighAtsScoreForStrongResume() throws Exception {
        JsonNode resume = mapper.readTree("""
            {
              "basics": {
                "name": "Ada Lovelace",
                "title": "Staff Backend Engineer",
                "email": "ada@example.com",
                "phone": "+1-555-0100",
                "github": "https://github.com/ada",
                "summary": "Experienced distributed systems engineer specializing in high-throughput Java and PostgreSQL architectures."
              },
              "skills": {
                "Backend": "Java, Spring Boot, PostgreSQL, Docker, Kubernetes"
              },
              "experience": [
                {
                  "company": "Acme Corp",
                  "title": "Staff Engineer",
                  "date": "2021 - Present",
                  "highlights": [
                    "Built event-driven PDF pipeline handling 50k requests per day.",
                    "Reduced p99 latency by 42% through caching and async workers.",
                    "Led migration of 12 microservices to Java 21 virtual threads.",
                    "Automated CI/CD deployment workflow saving 15 hours weekly."
                  ]
                }
              ],
              "education": [
                {
                  "institution": "MIT",
                  "degree": "B.S. Computer Science"
                }
              ]
            }
            """);

        ResumeAnalysisService.AtsReport report = service.analyzeAts(resume);
        assertEquals(100, report.score());
        assertEquals("A", report.grade());
        assertEquals(4, report.totalBullets());
        assertEquals(4, report.quantifiedBullets());
        assertEquals(4, report.actionVerbBullets());
    }

    @Test
    void matchesJobDescriptionKeywords() throws Exception {
        JsonNode resume = mapper.readTree("""
            {
              "basics": { "name": "Ada", "summary": "Java Spring Boot PostgreSQL engineer" },
              "skills": { "Backend": "Java, Spring Boot, Docker, REST" }
            }
            """);

        String jd = "Seeking a Java Spring Boot engineer with PostgreSQL, Kubernetes, and Kafka experience.";
        ResumeAnalysisService.KeywordMatchReport report = service.matchJobDescription(resume, jd);

        assertTrue(report.matchPercentage() > 0);
        assertTrue(report.matchedKeywords().contains("java"));
        assertTrue(report.matchedKeywords().contains("postgresql"));
        assertTrue(report.missingKeywords().contains("kubernetes"));
        assertTrue(report.missingKeywords().contains("kafka"));
    }
}
