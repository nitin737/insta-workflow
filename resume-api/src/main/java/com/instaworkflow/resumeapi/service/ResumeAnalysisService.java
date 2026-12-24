package com.instaworkflow.resumeapi.service;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.stereotype.Service;

import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class ResumeAnalysisService {

    private static final Pattern METRIC_PATTERN = Pattern.compile("\\b\\d+(?:[.,]\\d+)?(?:%|\\+|x|k|m|b|\\s*(?:ms|s|users|requests|clients|hrs|hours|days))?", Pattern.CASE_INSENSITIVE);
    private static final Pattern WORD_PATTERN = Pattern.compile("[a-zA-Z][a-zA-Z0-9+#.-]{1,}");

    private static final Set<String> ACTION_VERBS = Set.of(
            "led", "built", "designed", "implemented", "architected", "developed", "improved",
            "reduced", "increased", "optimized", "automated", "launched", "delivered", "scaled",
            "created", "migrated", "managed", "mentored", "engineered", "deployed", "spearheaded",
            "streamlined", "accelerated", "resolved", "refactored"
    );

    private static final Set<String> STOP_WORDS = Set.of(
            "the", "and", "for", "with", "that", "this", "from", "your", "will", "have", "are",
            "our", "you", "not", "but", "all", "can", "who", "was", "has", "more", "about",
            "into", "than", "their", "them", "they", "been", "were", "also", "such", "other",
            "ability", "experience", "working", "strong", "using", "team", "work", "role",
            "years", "year", "must", "should", "preferred", "required", "plus", "including",
            "looking", "join", "help", "make", "across", "within", "well", "both", "very"
    );

    public AtsReport analyzeAts(JsonNode data) {
        int score = 0;
        List<String> passed = new ArrayList<>();
        List<String> suggestions = new ArrayList<>();

        JsonNode basics = data.path("basics");
        int contactPoints = 0;
        if (hasText(basics, "name")) contactPoints += 5;
        if (hasText(basics, "email")) contactPoints += 5;
        if (hasText(basics, "phone")) contactPoints += 5;
        if (hasText(basics, "linkedin") || hasText(basics, "github") || hasText(basics, "website")) contactPoints += 5;
        score += contactPoints;
        if (contactPoints == 20) {
            passed.add("Complete contact information (name, email, phone, and profile link).");
        } else {
            suggestions.add("Add missing contact fields (email, phone, LinkedIn/GitHub/website).");
        }

        String summary = basics.path("summary").asText("").trim();
        if (summary.length() >= 50) {
            score += 15;
            passed.add("Includes a substantive professional summary.");
        } else if (!summary.isEmpty()) {
            score += 8;
            suggestions.add("Expand your professional summary to at least 2-3 concise sentences.");
        } else {
            suggestions.add("Add a professional summary tailored to your target role.");
        }

        JsonNode experience = data.path("experience");
        int totalBullets = 0;
        int quantifiedBullets = 0;
        int actionVerbBullets = 0;
        if (experience.isArray() && !experience.isEmpty()) {
            score += 15;
            passed.add("Work experience section is populated.");
            for (JsonNode exp : experience) {
                for (JsonNode h : exp.path("highlights")) {
                    String bullet = h.asText("").trim();
                    if (bullet.isEmpty()) continue;
                    totalBullets++;
                    if (METRIC_PATTERN.matcher(bullet).find()) {
                        quantifiedBullets++;
                    }
                    String firstWord = bullet.split("\\s+")[0].toLowerCase().replaceAll("[^a-z]", "");
                    if (ACTION_VERBS.contains(firstWord)) {
                        actionVerbBullets++;
                    }
                }
            }
        } else {
            suggestions.add("Add at least one relevant work experience entry.");
        }

        if (totalBullets >= 4) {
            double quantifiedRatio = (double) quantifiedBullets / totalBullets;
            if (quantifiedRatio >= 0.4) {
                score += 20;
                passed.add("Strong use of quantified metrics (" + quantifiedBullets + "/" + totalBullets + " bullets).");
            } else if (quantifiedBullets > 0) {
                score += 10;
                suggestions.add("Quantify more bullets with metrics (%, $, time saved, scale). Currently " + quantifiedBullets + "/" + totalBullets + ".");
            } else {
                suggestions.add("Add measurable numbers or outcomes to your experience bullet points.");
            }

            double actionRatio = (double) actionVerbBullets / totalBullets;
            if (actionRatio >= 0.5) {
                score += 15;
                passed.add("Most bullets start with strong action verbs (" + actionVerbBullets + "/" + totalBullets + ").");
            } else {
                score += 7;
                suggestions.add("Start more bullet points with strong action verbs (e.g., Built, Led, Reduced, Optimized).");
            }
        } else {
            suggestions.add("Include at least 4 concise achievement bullets across your experience entries.");
        }

        JsonNode skills = data.path("skills");
        if (skills.isObject() && !skills.isEmpty()) {
            score += 10;
            passed.add("Skills section is present and categorized.");
        } else {
            suggestions.add("Add a categorized skills section to improve ATS keyword matching.");
        }

        JsonNode education = data.path("education");
        if (education.isArray() && !education.isEmpty()) {
            score += 5;
            passed.add("Education section is present.");
        } else {
            suggestions.add("Add your education history.");
        }

        int finalScore = Math.min(100, score);
        String grade = finalScore >= 85 ? "A" : finalScore >= 70 ? "B" : finalScore >= 55 ? "C" : "D";
        return new AtsReport(finalScore, grade, totalBullets, quantifiedBullets, actionVerbBullets, passed, suggestions);
    }

    public KeywordMatchReport matchJobDescription(JsonNode data, String jobDescription) {
        if (jobDescription == null || jobDescription.isBlank()) {
            throw new IllegalArgumentException("jobDescription must not be blank");
        }

        String resumeText = data.toString().toLowerCase();
        Set<String> resumeTokens = extractKeywords(resumeText);
        Map<String, Integer> jdFreq = new LinkedHashMap<>();

        Matcher matcher = WORD_PATTERN.matcher(jobDescription.toLowerCase());
        while (matcher.find()) {
            String token = normalizeToken(matcher.group());
            if (token.length() >= 3 && !STOP_WORDS.contains(token)) {
                jdFreq.merge(token, 1, Integer::sum);
            }
        }

        List<String> targetKeywords = jdFreq.entrySet().stream()
                .sorted(Map.Entry.<String, Integer>comparingByValue().reversed())
                .limit(30)
                .map(Map.Entry::getKey)
                .toList();

        List<String> matched = new ArrayList<>();
        List<String> missing = new ArrayList<>();
        for (String kw : targetKeywords) {
            if (resumeTokens.contains(kw)) {
                matched.add(kw);
            } else {
                missing.add(kw);
            }
        }

        int matchPercentage = targetKeywords.isEmpty()
                ? 0
                : (int) Math.round((matched.size() * 100.0) / targetKeywords.size());

        List<String> recommendations = new ArrayList<>();
        if (!missing.isEmpty()) {
            recommendations.add("Consider weaving relevant missing keywords into your summary, skills, or experience: "
                    + String.join(", ", missing.stream().limit(10).toList()));
        } else {
            recommendations.add("Great keyword coverage! Focus on quantifying your impact in top experience bullets.");
        }

        return new KeywordMatchReport(matchPercentage, targetKeywords.size(), matched, missing, recommendations);
    }

    private Set<String> extractKeywords(String text) {
        Set<String> tokens = new HashSet<>();
        Matcher matcher = WORD_PATTERN.matcher(text);
        while (matcher.find()) {
            String token = normalizeToken(matcher.group());
            if (token.length() >= 2 && !STOP_WORDS.contains(token)) {
                tokens.add(token);
            }
        }
        return tokens;
    }

    private String normalizeToken(String raw) {
        return raw.replaceAll("^[^a-zA-Z0-9]+|[^a-zA-Z0-9+#]+$", "").toLowerCase();
    }

    private boolean hasText(JsonNode parent, String field) {
        return parent != null && !parent.path(field).asText("").isBlank();
    }

    public record AtsReport(
        int score,
        String grade,
        int totalBullets,
        int quantifiedBullets,
        int actionVerbBullets,
        List<String> passedChecks,
        List<String> suggestions
    ) {}

    public record KeywordMatchReport(
        int matchPercentage,
        int totalKeywordsAnalyzed,
        List<String> matchedKeywords,
        List<String> missingKeywords,
        List<String> recommendations
    ) {}
}
