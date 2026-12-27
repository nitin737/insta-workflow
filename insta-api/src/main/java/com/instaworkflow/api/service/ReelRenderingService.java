package com.instaworkflow.api.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.dto.ReelSpecSnapshot;
import com.instaworkflow.api.dto.ReelStoryboard;
import com.instaworkflow.api.dto.SlideBlock;
import com.instaworkflow.api.dto.VideoProbe;
import com.instaworkflow.api.entity.BrandKitEntity;
import com.instaworkflow.api.repository.BrandKitRepository;
import com.instaworkflow.api.service.storage.StorageService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class ReelRenderingService {

    private static final Logger log = LoggerFactory.getLogger(ReelRenderingService.class);
    private static final Pattern STYLE_PATTERN = Pattern.compile("<style[^>]*>(.*?)</style>", Pattern.DOTALL | Pattern.CASE_INSENSITIVE);
    private static final Pattern STAGE_PATTERN = Pattern.compile("<div class=\"story-stage\">(.*)</div>\\s*</body>", Pattern.DOTALL | Pattern.CASE_INSENSITIVE);
    private static final String DEFAULT_OUTRO_ACCENT = "#00E5FF";
    private static final String DEFAULT_OUTRO_BG = "#0B0F19";

    private final RestClient ssrRendererClient;
    private final String ssrRendererUrl;
    private final VideoRendererClient videoRendererClient;
    private final StorageService storageService;
    private final BrandKitRepository brandKitRepository;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Autowired
    public ReelRenderingService(
            @Value("${app.renderer.url:}") String ssrRendererUrl,
            VideoRendererClient videoRendererClient,
            StorageService storageService,
            BrandKitRepository brandKitRepository) {
        this(ssrRendererUrl, buildSsrClient(ssrRendererUrl), videoRendererClient, storageService, brandKitRepository);
    }

    ReelRenderingService(
            String ssrRendererUrl,
            RestClient ssrRendererClient,
            VideoRendererClient videoRendererClient,
            StorageService storageService,
            BrandKitRepository brandKitRepository) {
        this.ssrRendererUrl = ssrRendererUrl != null ? ssrRendererUrl.trim() : "";
        this.ssrRendererClient = ssrRendererClient;
        this.videoRendererClient = videoRendererClient;
        this.storageService = storageService;
        this.brandKitRepository = brandKitRepository;
    }

    private static RestClient buildSsrClient(String url) {
        String trimmed = url != null ? url.trim() : "";
        if (trimmed.isEmpty()) {
            return null;
        }
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(2_000);
        factory.setReadTimeout(10_000);
        return RestClient.builder().baseUrl(trimmed).requestFactory(factory).build();
    }

    public ReelRenderArtifacts renderReel(
            ReelStoryboard storyboard,
            String templateName,
            String pillar,
            String tone,
            String brandKitId,
            Long tenantId,
            String sourceKind) {
        if (storyboard == null || storyboard.scenes() == null || storyboard.scenes().isEmpty()) {
            throw new IllegalArgumentException("Reel storyboard must contain at least 3 scenes.");
        }

        BrandKitEntity brandKit = resolveBrandKit(brandKitId, tenantId);
        String combinedHtml = renderScenesAsStoryHtml(storyboard, templateName, pillar, tone, brandKit);
        List<String> slideIds = new ArrayList<>(storyboard.scenes().size());
        List<Double> durations = new ArrayList<>(storyboard.scenes().size());
        for (int i = 0; i < storyboard.scenes().size(); i++) {
            slideIds.add("slide-" + (i + 1));
            durations.add(storyboard.scenes().get(i).durationSeconds());
        }

        String outroHtml = storyboard.includeOutro() ? buildOutroHtml(brandKit, storyboard.topic()) : null;
        String audioTrackId = (storyboard.audioTrackId() != null && !storyboard.audioTrackId().isBlank())
                ? storyboard.audioTrackId()
                : "none";

        VideoRendererClient.RenderReelResponse response = videoRendererClient.renderReel(
                new VideoRendererClient.RenderReelRequest(
                        combinedHtml,
                        slideIds,
                        outroHtml,
                        durations,
                        "fade",
                        audioTrackId,
                        30,
                        VideoProbe.MAX_VIDEO_BYTES));

        String renderId = response.renderId();
        Path videoTemp = null;
        Path coverTemp = null;
        String uploadedVideoName = null;
        String uploadedCoverName = null;

        try {
            VideoProbe probe = response.probe();
            if (probe == null) {
                throw new IllegalArgumentException("video-renderer did not return VideoProbe metadata.");
            }
            probe.validateCompliance(VideoProbe.MAX_VIDEO_BYTES);

            videoTemp = Files.createTempFile("reel-", ".mp4");
            videoRendererClient.downloadArtifact(renderId, videoTemp);

            String safeTopic = sanitizeTopic(storyboard.topic());
            String runId = UUID.randomUUID().toString().substring(0, 8);
            String videoFileName = safeTopic + "_reel_" + runId;
            String coverFileName = safeTopic + "_reel_cover_" + runId;

            String coverUrl = null;
            if (response.coverUrl() != null && !response.coverUrl().isBlank()) {
                coverTemp = Files.createTempFile("reel-cover-", ".jpg");
                boolean hasCover = videoRendererClient.downloadCover(renderId, coverTemp);
                if (hasCover && Files.size(coverTemp) > 0) {
                    byte[] coverBytes = Files.readAllBytes(coverTemp);
                    coverUrl = storageService.saveImage(coverBytes, coverFileName);
                    uploadedCoverName = coverFileName;
                }
            }

            String videoUrl = storageService.saveVideo(videoTemp, videoFileName);
            uploadedVideoName = videoFileName;
            if (videoUrl == null || videoUrl.isBlank()) {
                throw new IllegalStateException("Storage returned an empty URL for rendered Reel MP4.");
            }

            ReelSpecSnapshot snapshot = new ReelSpecSnapshot(
                    sourceKind,
                    storyboard,
                    probe,
                    response.renderDurationMs(),
                    response.audioTrackUsed());
            String reelSpecJson = objectMapper.writeValueAsString(snapshot);

            log.info("Completed REEL render (source={}, renderId={}, renderDurationMs={}, durationSeconds={}, sizeBytes={}, codec={}/{}, audioTrackUsed={})",
                    sourceKind, renderId, response.renderDurationMs(),
                    probe.durationSeconds(), probe.fileSizeBytes(),
                    probe.videoCodec(), probe.audioCodec(), response.audioTrackUsed());

            return new ReelRenderArtifacts(
                    videoUrl,
                    coverUrl,
                    probe.durationSeconds(),
                    probe.fileSizeBytes(),
                    response.audioTrackUsed(),
                    probe,
                    response.renderDurationMs(),
                    reelSpecJson);
        } catch (Exception ex) {
            if (uploadedCoverName != null) {
                try {
                    storageService.deleteImage(uploadedCoverName);
                } catch (Exception cleanupEx) {
                    log.warn("Best-effort cover cleanup failed for '{}': {}",
                            uploadedCoverName, SecretRedactor.redact(cleanupEx.getMessage()));
                }
            }
            if (uploadedVideoName != null) {
                try {
                    storageService.deleteVideo(uploadedVideoName);
                } catch (Exception cleanupEx) {
                    log.warn("Best-effort video cleanup failed for '{}': {}",
                            uploadedVideoName, SecretRedactor.redact(cleanupEx.getMessage()));
                }
            }
            if (ex instanceof RuntimeException re) {
                throw re;
            }
            throw new IllegalStateException("Failed to store rendered Reel: " + SecretRedactor.redact(ex.getMessage()), ex);
        } finally {
            deleteQuietly(videoTemp);
            deleteQuietly(coverTemp);
            videoRendererClient.deleteArtifact(renderId);
        }
    }

    private String renderScenesAsStoryHtml(
            ReelStoryboard storyboard,
            String templateName,
            String pillar,
            String tone,
            BrandKitEntity brandKit) {
        if (ssrRendererClient == null) {
            throw new IllegalStateException(
                    "SSR renderer is unreachable (app.renderer.url is not configured); cannot render 9:16 REEL frames.");
        }

        Set<String> mergedCss = new LinkedHashSet<>();
        List<String> fragments = new ArrayList<>(storyboard.scenes().size());
        String handle = (brandKit != null && brandKit.getHandle() != null && !brandKit.getHandle().isBlank())
                ? brandKit.getHandle()
                : null;

        for (int i = 0; i < storyboard.scenes().size(); i++) {
            int slideNum = i + 1;
            SlideBlock block = storyboard.scenes().get(i).slideBlock();
            if (block == null) {
                throw new IllegalArgumentException("Reel scene " + slideNum + " has no renderable slide block.");
            }
            Map<String, Object> body = new HashMap<>();
            body.put("topic", storyboard.topic());
            body.put("pillar", pillar);
            body.put("tone", tone);
            body.put("templateName", (templateName != null && !templateName.isBlank()) ? templateName : "v1");
            body.put("format", "story");
            body.put("aspectRatio", "9:16");
            if (handle != null) {
                body.put("handle", handle);
            }
            String payloadJson;
            try {
                // Use writerFor(SlideBlock.class) so Jackson 2 always emits the @JsonTypeInfo("type") discriminator
                String slideJson = objectMapper.writerFor(SlideBlock.class).writeValueAsString(block);
                var slideNode = objectMapper.readTree(slideJson);
                body.put("slides", List.of(slideNode));
                payloadJson = objectMapper.writeValueAsString(body);
            } catch (Exception ex) {
                throw new IllegalArgumentException(
                        "Failed to serialize REEL scene " + slideNum + " payload for SSR renderer.", ex);
            }

            RenderingService.SidecarRenderResponse res;
            try {
                String rawRes = ssrRendererClient.post()
                        .uri("/render")
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(payloadJson)
                        .retrieve()
                        .body(String.class);
                if (rawRes == null || rawRes.isBlank()) {
                    res = null;
                } else {
                    var node = objectMapper.readTree(rawRes);
                    List<String> ids = new ArrayList<>();
                    if (node.path("slideIds").isArray()) {
                        for (var idNode : node.path("slideIds")) {
                            ids.add(idNode.asText());
                        }
                    }
                    res = new RenderingService.SidecarRenderResponse(
                            node.path("html").asText(null),
                            node.path("slideCount").asInt(0),
                            ids);
                }
            } catch (Exception ex) {
                throw new IllegalStateException(
                        "SSR renderer is unreachable at " + ssrRendererUrl
                                + "; cannot render 9:16 REEL scene " + slideNum + " ("
                                + SecretRedactor.redact(ex.getMessage()) + ").",
                        ex);
            }
            if (res == null || res.html() == null || res.html().isBlank()) {
                throw new IllegalStateException("SSR renderer returned empty HTML for REEL scene " + slideNum + ".");
            }

            Matcher styleMatcher = STYLE_PATTERN.matcher(res.html());
            while (styleMatcher.find()) {
                String css = styleMatcher.group(1).trim();
                if (!css.isEmpty()) {
                    mergedCss.add(css);
                }
            }

            Matcher stageMatcher = STAGE_PATTERN.matcher(res.html());
            String inner = stageMatcher.find() ? stageMatcher.group(1).trim() : res.html();
            // Rewrite SSR single-frame IDs and page counter so every scene wrapper/inner has unique IDs and shows slideNum / total
            String rewritten = inner
                    .replace("id=\"slide-1-wrap\"", "id=\"slide-" + slideNum + "-wrap\"")
                    .replace("id=\"slide-1\"", "id=\"slide-" + slideNum + "\"")
                    .replace(">1 / 1<", ">" + slideNum + " / " + storyboard.scenes().size() + "<");
            fragments.add(rewritten);
        }

        String reelFrameOverrides = """
                .story-stage .slide-inner {
                  background-size: cover !important;
                  background-position: center !important;
                  background-repeat: no-repeat !important;
                }
                .story-stage .slide-inner::after,
                .story-stage .footer-action,
                .story-stage .github-avatar {
                  display: none !important;
                }
                .story-stage .github-avatar-row {
                  justify-content: center !important;
                }
                """;

        return """
                <!DOCTYPE html>
                <html>
                <head>
                  <meta charset="utf-8">
                  <title>Reel</title>
                  <style>
                    %s
                    %s
                  </style>
                </head>
                <body style="margin: 0; padding: 0;">
                  <div class="story-stage">
                    %s
                  </div>
                </body>
                </html>
                """.formatted(String.join("\n", mergedCss), reelFrameOverrides, String.join("\n", fragments));
    }

    static String buildOutroHtml(BrandKitEntity brandKit, String topic) {
        String bg = (brandKit != null && brandKit.getBgHex() != null && !brandKit.getBgHex().isBlank())
                ? escapeHtml(brandKit.getBgHex()) : DEFAULT_OUTRO_BG;
        String accent = (brandKit != null && brandKit.getAccent() != null && !brandKit.getAccent().isBlank())
                ? escapeHtml(brandKit.getAccent()) : DEFAULT_OUTRO_ACCENT;
        String name = (brandKit != null && brandKit.getName() != null && !brandKit.getName().isBlank())
                ? escapeHtml(brandKit.getName()) : "Follow for more";
        String handle = (brandKit != null && brandKit.getHandle() != null && !brandKit.getHandle().isBlank())
                ? escapeHtml(brandKit.getHandle()) : "@golang_verse";
        String ctaFooter = (brandKit != null && brandKit.getCtaFooter() != null && !brandKit.getCtaFooter().isBlank())
                ? escapeHtml(brandKit.getCtaFooter()) : "Save & share this Reel";

        return """
                <!DOCTYPE html>
                <html>
                <head>
                  <meta charset="utf-8">
                  <style>
                    html, body {
                      width: 1080px; height: 1920px; margin: 0; padding: 0;
                      background: %s; color: #F8FAFC;
                      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
                      display: flex; align-items: center; justify-content: center;
                    }
                    .outro {
                      width: 1080px; height: 1920px; box-sizing: border-box;
                      padding: 260px 96px; display: flex; flex-direction: column;
                      align-items: center; justify-content: center; text-align: center; gap: 36px;
                    }
                    .handle { font-size: 64px; font-weight: 800; color: %s; letter-spacing: -0.02em; }
                    .name { font-size: 40px; font-weight: 600; color: #E2E8F0; }
                    .cta { font-size: 32px; color: #94A3B8; margin-top: 24px; }
                    .rule { width: 120px; height: 6px; border-radius: 999px; background: %s; }
                  </style>
                </head>
                <body>
                  <div class="outro">
                    <div class="rule"></div>
                    <div class="handle">%s</div>
                    <div class="name">%s</div>
                    <div class="cta">%s</div>
                  </div>
                </body>
                </html>
                """.formatted(bg, accent, accent, handle, name, ctaFooter);
    }

    private BrandKitEntity resolveBrandKit(String brandKitId, Long tenantId) {
        if (brandKitId == null || brandKitId.isBlank() || brandKitRepository == null) {
            return null;
        }
        long effectiveTenantId = tenantId != null ? tenantId : GenerationService.DEFAULT_TENANT_ID;
        return brandKitRepository.findByIdAndTenantId(brandKitId.trim(), effectiveTenantId).orElse(null);
    }

    private static String sanitizeTopic(String topic) {
        String safe = topic != null ? topic.replaceAll("[^a-zA-Z0-9-_]", "").toLowerCase() : "reel";
        return safe.isBlank() ? "reel" : safe;
    }

    private static String escapeHtml(String raw) {
        return raw.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&#39;");
    }

    private static void deleteQuietly(Path path) {
        if (path == null) {
            return;
        }
        try {
            Files.deleteIfExists(path);
        } catch (Exception ignored) {
            // Best-effort temp file cleanup
        }
    }

    public record ReelRenderArtifacts(
            String videoUrl,
            String coverUrl,
            double durationSeconds,
            long videoSizeBytes,
            String audioTrackUsed,
            VideoProbe probe,
            long renderDurationMs,
            String reelSpecJson) {
    }
}
