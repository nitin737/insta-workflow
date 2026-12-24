package com.instaworkflow.resumeapi.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.stereotype.Service;

import java.util.Iterator;
import java.util.Map;

@Service
public class ResumeExportService {

    private final ObjectMapper objectMapper;

    public ResumeExportService(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public ExportResult export(JsonNode data, String format) {
        String normalized = format == null ? "markdown" : format.trim().toLowerCase();
        return switch (normalized) {
            case "markdown", "md" -> new ExportResult("text/markdown;charset=UTF-8", "resume.md", toMarkdown(data));
            case "text", "txt", "ats" -> new ExportResult("text/plain;charset=UTF-8", "resume.txt", toPlainText(data));
            case "jsonresume", "json" -> new ExportResult("application/json", "resume.json", toJsonResume(data));
            default -> throw new IllegalArgumentException("Unsupported export format: " + format + ". Supported: markdown, text, jsonresume");
        };
    }

    public String toMarkdown(JsonNode data) {
        StringBuilder sb = new StringBuilder();
        JsonNode basics = data.path("basics");
        if (!basics.isMissingNode()) {
            appendIfPresent(sb, "# ", basics.path("name").asText(""), "\n");
            appendIfPresent(sb, "**", basics.path("title").asText(""), "**\n\n");
            StringBuilder contact = new StringBuilder();
            appendJoined(contact, basics.path("email").asText(""), " | ");
            appendJoined(contact, basics.path("phone").asText(""), " | ");
            appendJoined(contact, basics.path("location").asText(""), " | ");
            appendJoined(contact, basics.path("linkedin").asText(""), " | ");
            appendJoined(contact, basics.path("github").asText(""), " | ");
            appendJoined(contact, basics.path("website").asText(""), " | ");
            if (!contact.isEmpty()) {
                sb.append(contact).append("\n\n");
            }
            if (!basics.path("summary").asText("").isBlank()) {
                sb.append("## Summary\n\n").append(basics.path("summary").asText()).append("\n\n");
            }
        }

        appendSkillsMarkdown(sb, data.path("skills"));
        appendExperienceMarkdown(sb, data.path("experience"));
        appendProjectsMarkdown(sb, data.path("projects"));
        appendEducationMarkdown(sb, data.path("education"));
        appendCertificationsMarkdown(sb, data.path("certifications"));
        appendLanguagesMarkdown(sb, data.path("languages"));
        return sb.toString().trim() + "\n";
    }

    public String toPlainText(JsonNode data) {
        StringBuilder sb = new StringBuilder();
        JsonNode basics = data.path("basics");
        if (!basics.isMissingNode()) {
            sb.append(basics.path("name").asText("").toUpperCase()).append("\n");
            appendIfPresent(sb, "", basics.path("title").asText(""), "\n");
            StringBuilder contact = new StringBuilder();
            appendJoined(contact, basics.path("email").asText(""), " | ");
            appendJoined(contact, basics.path("phone").asText(""), " | ");
            appendJoined(contact, basics.path("location").asText(""), " | ");
            appendJoined(contact, basics.path("linkedin").asText(""), " | ");
            appendJoined(contact, basics.path("github").asText(""), " | ");
            if (!contact.isEmpty()) {
                sb.append(contact).append("\n");
            }
            sb.append("\n");
            if (!basics.path("summary").asText("").isBlank()) {
                sb.append("SUMMARY\n").append(basics.path("summary").asText()).append("\n\n");
            }
        }

        JsonNode skills = data.path("skills");
        if (skills.isObject() && !skills.isEmpty()) {
            sb.append("SKILLS\n");
            Iterator<Map.Entry<String, JsonNode>> fields = skills.fields();
            while (fields.hasNext()) {
                Map.Entry<String, JsonNode> entry = fields.next();
                sb.append(entry.getKey()).append(": ").append(entry.getValue().asText("")).append("\n");
            }
            sb.append("\n");
        }

        JsonNode experience = data.path("experience");
        if (experience.isArray() && !experience.isEmpty()) {
            sb.append("EXPERIENCE\n");
            for (JsonNode exp : experience) {
                sb.append(exp.path("title").asText("")).append(" - ").append(exp.path("company").asText(""));
                if (!exp.path("date").asText("").isBlank()) {
                    sb.append(" (").append(exp.path("date").asText()).append(")");
                }
                sb.append("\n");
                for (JsonNode h : exp.path("highlights")) {
                    sb.append("- ").append(h.asText("")).append("\n");
                }
                sb.append("\n");
            }
        }

        JsonNode education = data.path("education");
        if (education.isArray() && !education.isEmpty()) {
            sb.append("EDUCATION\n");
            for (JsonNode edu : education) {
                sb.append(edu.path("degree").asText("")).append(" - ").append(edu.path("institution").asText(""));
                if (!edu.path("date").asText("").isBlank()) {
                    sb.append(" (").append(edu.path("date").asText()).append(")");
                }
                sb.append("\n");
            }
            sb.append("\n");
        }

        return sb.toString().trim() + "\n";
    }

    public String toJsonResume(JsonNode data) {
        ObjectNode root = objectMapper.createObjectNode();
        root.put("$schema", "https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json");

        JsonNode basics = data.path("basics");
        ObjectNode jrBasics = root.putObject("basics");
        jrBasics.put("name", basics.path("name").asText(""));
        jrBasics.put("label", basics.path("title").asText(""));
        jrBasics.put("email", basics.path("email").asText(""));
        jrBasics.put("phone", basics.path("phone").asText(""));
        jrBasics.put("url", basics.path("website").asText(""));
        jrBasics.put("summary", basics.path("summary").asText(""));

        ArrayNode profiles = jrBasics.putArray("profiles");
        if (!basics.path("linkedin").asText("").isBlank()) {
            profiles.addObject().put("network", "LinkedIn").put("url", basics.path("linkedin").asText());
        }
        if (!basics.path("github").asText("").isBlank()) {
            profiles.addObject().put("network", "GitHub").put("url", basics.path("github").asText());
        }

        ArrayNode work = root.putArray("work");
        for (JsonNode exp : data.path("experience")) {
            ObjectNode w = work.addObject();
            w.put("name", exp.path("company").asText(""));
            w.put("position", exp.path("title").asText(""));
            w.put("location", exp.path("location").asText(""));
            w.put("startDate", exp.path("date").asText(""));
            ArrayNode highlights = w.putArray("highlights");
            for (JsonNode h : exp.path("highlights")) {
                highlights.add(h.asText(""));
            }
        }

        ArrayNode education = root.putArray("education");
        for (JsonNode edu : data.path("education")) {
            ObjectNode e = education.addObject();
            e.put("institution", edu.path("institution").asText(""));
            e.put("studyType", edu.path("degree").asText(""));
            e.put("startDate", edu.path("date").asText(""));
        }

        ArrayNode skills = root.putArray("skills");
        JsonNode srcSkills = data.path("skills");
        if (srcSkills.isObject()) {
            Iterator<Map.Entry<String, JsonNode>> fields = srcSkills.fields();
            while (fields.hasNext()) {
                Map.Entry<String, JsonNode> entry = fields.next();
                ObjectNode s = skills.addObject();
                s.put("name", entry.getKey());
                ArrayNode keywords = s.putArray("keywords");
                for (String kw : entry.getValue().asText("").split(",")) {
                    String trimmed = kw.trim();
                    if (!trimmed.isEmpty()) {
                        keywords.add(trimmed);
                    }
                }
            }
        }

        if (data.has("projects")) {
            root.set("projects", data.get("projects"));
        }
        if (data.has("certifications")) {
            root.set("certificates", data.get("certifications"));
        }
        if (data.has("languages")) {
            root.set("languages", data.get("languages"));
        }

        try {
            return objectMapper.writerWithDefaultPrettyPrinter().writeValueAsString(root);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to serialize JSON Resume", e);
        }
    }

    private void appendSkillsMarkdown(StringBuilder sb, JsonNode skills) {
        if (!skills.isObject() || skills.isEmpty()) {
            return;
        }
        sb.append("## Skills\n\n");
        Iterator<Map.Entry<String, JsonNode>> fields = skills.fields();
        while (fields.hasNext()) {
            Map.Entry<String, JsonNode> entry = fields.next();
            sb.append("- **").append(entry.getKey()).append(":** ").append(entry.getValue().asText("")).append("\n");
        }
        sb.append("\n");
    }

    private void appendExperienceMarkdown(StringBuilder sb, JsonNode experience) {
        if (!experience.isArray() || experience.isEmpty()) {
            return;
        }
        sb.append("## Experience\n\n");
        for (JsonNode exp : experience) {
            sb.append("### ").append(exp.path("title").asText("")).append(" — ").append(exp.path("company").asText("")).append("\n");
            if (!exp.path("date").asText("").isBlank() || !exp.path("location").asText("").isBlank()) {
                sb.append("*").append(exp.path("date").asText(""));
                if (!exp.path("location").asText("").isBlank()) {
                    sb.append(" | ").append(exp.path("location").asText());
                }
                sb.append("*\n\n");
            }
            for (JsonNode h : exp.path("highlights")) {
                sb.append("- ").append(h.asText("")).append("\n");
            }
            sb.append("\n");
        }
    }

    private void appendProjectsMarkdown(StringBuilder sb, JsonNode projects) {
        if (!projects.isArray() || projects.isEmpty()) {
            return;
        }
        sb.append("## Projects\n\n");
        for (JsonNode proj : projects) {
            sb.append("### ").append(proj.path("name").asText("")).append("\n");
            if (!proj.path("description").asText("").isBlank()) {
                sb.append(proj.path("description").asText()).append("\n");
            }
            for (JsonNode h : proj.path("highlights")) {
                sb.append("- ").append(h.asText("")).append("\n");
            }
            sb.append("\n");
        }
    }

    private void appendEducationMarkdown(StringBuilder sb, JsonNode education) {
        if (!education.isArray() || education.isEmpty()) {
            return;
        }
        sb.append("## Education\n\n");
        for (JsonNode edu : education) {
            sb.append("- **").append(edu.path("degree").asText("")).append("**, ").append(edu.path("institution").asText(""));
            if (!edu.path("date").asText("").isBlank()) {
                sb.append(" (").append(edu.path("date").asText()).append(")");
            }
            sb.append("\n");
        }
        sb.append("\n");
    }

    private void appendCertificationsMarkdown(StringBuilder sb, JsonNode certs) {
        if (!certs.isArray() || certs.isEmpty()) {
            return;
        }
        sb.append("## Certifications\n\n");
        for (JsonNode cert : certs) {
            sb.append("- ").append(cert.path("name").asText(""));
            if (!cert.path("issuer").asText("").isBlank()) {
                sb.append(" — ").append(cert.path("issuer").asText());
            }
            if (!cert.path("date").asText("").isBlank()) {
                sb.append(" (").append(cert.path("date").asText()).append(")");
            }
            sb.append("\n");
        }
        sb.append("\n");
    }

    private void appendLanguagesMarkdown(StringBuilder sb, JsonNode languages) {
        if (!languages.isArray() || languages.isEmpty()) {
            return;
        }
        sb.append("## Languages\n\n");
        for (JsonNode lang : languages) {
            sb.append("- ").append(lang.path("language").asText(""));
            if (!lang.path("fluency").asText("").isBlank()) {
                sb.append(" (").append(lang.path("fluency").asText()).append(")");
            }
            sb.append("\n");
        }
        sb.append("\n");
    }

    private void appendIfPresent(StringBuilder sb, String prefix, String value, String suffix) {
        if (value != null && !value.isBlank()) {
            sb.append(prefix).append(value).append(suffix);
        }
    }

    private void appendJoined(StringBuilder sb, String value, String delimiter) {
        if (value != null && !value.isBlank()) {
            if (!sb.isEmpty()) {
                sb.append(delimiter);
            }
            sb.append(value);
        }
    }

    public record ExportResult(String contentType, String filename, String content) {}
}
