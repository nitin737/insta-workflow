package com.instaworkflow.api.service;

import com.instaworkflow.api.dto.CarouselData;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class GitHubMetadataService {

    private static final Logger log = LoggerFactory.getLogger(GitHubMetadataService.class);
    private static final Pattern REPO_PATTERN = Pattern.compile("(?:https?://github\\.com/)?([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+?)(?:\\.git|/.*)?$");

    private final RestClient restClient;
    private final boolean enabled;

    public GitHubMetadataService(
            @Value("${app.github.api-url:https://api.github.com}") String apiUrl,
            @Value("${app.github.token:}") String token,
            @Value("${app.github.grounding-enabled:true}") boolean enabled) {
        this.enabled = enabled;
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(3000);
        factory.setReadTimeout(5000);

        var builder = RestClient.builder()
                .baseUrl(apiUrl)
                .requestFactory(factory)
                .defaultHeader("Accept", "application/vnd.github+json")
                .defaultHeader("User-Agent", "insta-workflow-api");

        if (token != null && !token.isBlank()) {
            builder.defaultHeader("Authorization", "Bearer " + token);
        }
        this.restClient = builder.build();
    }

    public Optional<GitHubRepoStats> fetchRepoStats(String topic) {
        if (!enabled || topic == null || topic.isBlank()) {
            return Optional.empty();
        }
        Matcher matcher = REPO_PATTERN.matcher(topic.trim());
        if (!matcher.matches()) {
            return Optional.empty();
        }

        String owner = matcher.group(1);
        String repo = matcher.group(2);

        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> repoJson = restClient.get()
                    .uri("/repos/{owner}/{repo}", owner, repo)
                    .retrieve()
                    .body(Map.class);

            if (repoJson == null) {
                return Optional.empty();
            }

            int stargazers = toInt(repoJson.get("stargazers_count"));
            int forks = toInt(repoJson.get("forks_count"));
            int watchers = toInt(repoJson.get("subscribers_count"));
            if (watchers == 0) {
                watchers = toInt(repoJson.get("watchers_count"));
            }
            String description = repoJson.get("description") != null ? repoJson.get("description").toString() : "";
            String primaryLang = repoJson.get("language") != null ? repoJson.get("language").toString() : "Go";

            String license = "Open Source";
            if (repoJson.get("license") instanceof Map<?, ?> licMap && licMap.get("spdx_id") != null) {
                license = licMap.get("spdx_id").toString();
            }

            @SuppressWarnings("unchecked")
            List<String> topics = repoJson.get("topics") instanceof List<?> list
                    ? list.stream().map(Object::toString).limit(5).toList()
                    : List.of();

            String latestRelease = fetchLatestRelease(owner, repo).orElse("Latest");
            double[] langPcts = fetchLanguagePercentages(owner, repo, primaryLang);

            return Optional.of(new GitHubRepoStats(
                    owner,
                    repo,
                    formatStars(stargazers),
                    forks,
                    watchers,
                    license,
                    latestRelease,
                    description,
                    primaryLang,
                    langPcts[0],
                    langPcts[1],
                    topics));
        } catch (Exception e) {
            log.warn("GitHub grounding skipped for {}: {}", topic, e.getMessage());
            return Optional.empty();
        }
    }

    private Optional<String> fetchLatestRelease(String owner, String repo) {
        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> release = restClient.get()
                    .uri("/repos/{owner}/{repo}/releases/latest", owner, repo)
                    .retrieve()
                    .body(Map.class);
            if (release != null && release.get("tag_name") != null) {
                return Optional.of(release.get("tag_name").toString());
            }
        } catch (Exception e) {
            log.debug("No latest release found for {}/{}: {}", owner, repo, e.getMessage());
        }
        return Optional.empty();
    }

    private double[] fetchLanguagePercentages(String owner, String repo, String primaryLang) {
        try {
            @SuppressWarnings("unchecked")
            Map<String, Number> langs = restClient.get()
                    .uri("/repos/{owner}/{repo}/languages", owner, repo)
                    .retrieve()
                    .body(Map.class);
            if (langs != null && !langs.isEmpty()) {
                double total = langs.values().stream().mapToDouble(Number::doubleValue).sum();
                if (total > 0) {
                    double primaryBytes = langs.getOrDefault(primaryLang, 0).doubleValue();
                    if (primaryBytes == 0) {
                        primaryBytes = langs.values().stream().mapToDouble(Number::doubleValue).max().orElse(0);
                    }
                    double primaryPct = Math.round((primaryBytes / total) * 1000.0) / 10.0;
                    double otherPct = Math.round((100.0 - primaryPct) * 10.0) / 10.0;
                    return new double[]{primaryPct, Math.max(0.0, otherPct)};
                }
            }
        } catch (Exception e) {
            log.debug("Language breakdown unavailable for {}/{}: {}", owner, repo, e.getMessage());
        }
        return new double[]{95.0, 5.0};
    }

    public static String formatStars(int count) {
        if (count >= 1000) {
            double k = count / 1000.0;
            if (k >= 10) {
                return Math.round(k) + "k";
            }
            return (Math.round(k * 10.0) / 10.0) + "k";
        }
        return String.valueOf(count);
    }

    private static int toInt(Object val) {
        return val instanceof Number n ? n.intValue() : 0;
    }

    public record GitHubRepoStats(
            String owner,
            String repo,
            String starsFormatted,
            int forks,
            int watchers,
            String license,
            String latestRelease,
            String description,
            String primaryLanguage,
            double primaryLangPct,
            double otherLangPct,
            List<String> topics) {

        public String toPromptContext() {
            return """
                    Verified GitHub Metadata (DO NOT fabricate different numbers):
                    - Repository: %s/%s
                    - Stars: %s
                    - Forks: %d
                    - Watchers: %d
                    - Latest Release: %s
                    - License: %s
                    - Primary Language: %s (%.1f%% vs %.1f%% other)
                    - Description: %s
                    - Topics: %s
                    """.formatted(
                    owner, repo, starsFormatted, forks, watchers,
                    latestRelease, license, primaryLanguage,
                    primaryLangPct, otherLangPct, description, topics);
        }

        public CarouselData.Slide1 applyToSlide1(CarouselData.Slide1 slide1) {
            if (slide1 == null) {
                return null;
            }
            return slide1.toBuilder()
                    .owner(owner)
                    .repo(repo)
                    .stars(starsFormatted)
                    .forks(forks)
                    .watchers(watchers)
                    .license(license)
                    .latestRelease(latestRelease)
                    .langGoPct(primaryLangPct)
                    .langOtherPct(otherLangPct)
                    .tags(topics != null && !topics.isEmpty() ? topics : slide1.tags())
                    .build();
        }
    }
}
