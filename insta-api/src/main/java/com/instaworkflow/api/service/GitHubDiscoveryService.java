package com.instaworkflow.api.service;

import com.instaworkflow.api.dto.GenerationRequest;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.repository.JobRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

@Service
public class GitHubDiscoveryService {

    private static final Logger log = LoggerFactory.getLogger(GitHubDiscoveryService.class);

    private final GitHubMetadataService gitHubMetadataService;
    private final JobRepository jobRepository;
    private final GenerationService generationService;
    private final boolean autoDiscoveryEnabled;

    public GitHubDiscoveryService(
            GitHubMetadataService gitHubMetadataService,
            JobRepository jobRepository,
            GenerationService generationService,
            @Value("${app.discovery.enabled:false}") boolean autoDiscoveryEnabled) {
        this.gitHubMetadataService = gitHubMetadataService;
        this.jobRepository = jobRepository;
        this.generationService = generationService;
        this.autoDiscoveryEnabled = autoDiscoveryEnabled;
    }

    @Scheduled(cron = "${app.discovery.cron:0 0 8 * * MON,WED,FRI}")
    public void scheduledDiscovery() {
        if (!autoDiscoveryEnabled) {
            return;
        }
        discoverAndQueue("Go Bites", "educational", 2);
    }

    public List<Job> discoverAndQueue(String pillar, String tone, int limit) {
        String language = mapPillarToLanguage(pillar);
        List<String> candidates = gitHubMetadataService.searchTrendingRepos(language, 500, limit * 2);
        List<Job> queued = new ArrayList<>();

        for (String fullName : candidates) {
            if (queued.size() >= limit) {
                break;
            }
            if (jobRepository.existsByTopicIgnoreCase(fullName)) {
                log.debug("Skipping already covered repo: {}", fullName);
                continue;
            }
            GenerationRequest req = GenerationRequest.builder()
                    .topic(fullName)
                    .pillar(pillar)
                    .tone(tone)
                    .templateName("v1")
                    .build();
            queued.add(generationService.submitGenerationAsync(req));
        }

        log.info("Discovery queued {} new carousel jobs for pillar={}", queued.size(), pillar);
        return queued;
    }

    public record DiscoveryCandidate(
            String fullName,
            String sourceUrl,
            String language,
            boolean alreadyCovered) {}

    public List<DiscoveryCandidate> previewCandidates(String pillar, String tone, int limit) {
        String effectivePillar = (pillar == null || pillar.isBlank()) ? "Go Bites" : pillar;
        String language = mapPillarToLanguage(effectivePillar);
        List<String> fullNames = gitHubMetadataService.searchTrendingReposOrThrow(language, 500, limit);
        return fullNames.stream()
                .map(fullName -> new DiscoveryCandidate(
                        fullName,
                        "https://github.com/" + fullName,
                        language,
                        jobRepository.existsByTopicIgnoreCase(fullName)))
                .toList();
    }

    public List<String> searchTrendingReposOrThrow(String language, int minStars, int limit) {
        return gitHubMetadataService.searchTrendingReposOrThrow(language, minStars, limit);
    }

    String mapPillarToLanguage(String pillar) {
        String lower = pillar != null ? pillar.toLowerCase() : "";
        if (lower.contains("rust")) return "Rust";
        if (lower.contains("ai") || lower.contains("python")) return "Python";
        if (lower.contains("java")) return "Java";
        return "Go";
    }
}
