package com.instaworkflow.api.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.dto.AudioTrack;
import com.instaworkflow.api.dto.VideoProbe;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.io.IOException;
import java.io.InputStream;
import java.net.http.HttpClient;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.LongConsumer;

@Service
public class VideoRendererClient {

    private static final Logger log = LoggerFactory.getLogger(VideoRendererClient.class);
    public static final String TOKEN_HEADER = "X-Renderer-Token";
    public static final long BUSY_RETRY_DELAY_MS = 10_000L;

    private final RestClient restClient;
    private final String baseUrl;
    private final String token;
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final LongConsumer sleeper;
    private final long busyRetryDelayMs;

    @Autowired
    public VideoRendererClient(
            @Value("${app.video-renderer.url:}") String baseUrl,
            @Value("${app.video-renderer.token:}") String token) {
        this(baseUrl, token, buildRestClient(baseUrl), VideoRendererClient::sleepMillis, BUSY_RETRY_DELAY_MS);
    }

    VideoRendererClient(
            String baseUrl,
            String token,
            RestClient restClient,
            LongConsumer sleeper,
            long busyRetryDelayMs) {
        this.baseUrl = baseUrl != null ? baseUrl.trim() : "";
        this.token = token != null ? token.trim() : "";
        this.restClient = restClient;
        this.sleeper = sleeper != null ? sleeper : VideoRendererClient::sleepMillis;
        this.busyRetryDelayMs = Math.max(0L, busyRetryDelayMs);
    }

    private static RestClient buildRestClient(String baseUrl) {
        String trimmed = baseUrl != null ? baseUrl.trim() : "";
        if (trimmed.isEmpty()) {
            return null;
        }
        HttpClient httpClient = HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(5))
                .build();
        var factory = new JdkClientHttpRequestFactory(httpClient);
        factory.setReadTimeout(Duration.ofSeconds(120));
        return RestClient.builder().baseUrl(trimmed).requestFactory(factory).build();
    }

    private static void sleepMillis(long ms) {
        if (ms <= 0L) {
            return;
        }
        try {
            Thread.sleep(ms);
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while waiting to retry video-renderer.", ie);
        }
    }

    private RestClient requireClient() {
        if (restClient == null) {
            throw new VideoRendererUnavailableException(
                    "video-renderer is not configured (app.video-renderer.url is empty).");
        }
        return restClient;
    }

    private void applyToken(HttpHeaders headers) {
        if (!token.isEmpty()) {
            headers.set(TOKEN_HEADER, token);
        }
    }

    public List<AudioTrack> listAudioTracks() {
        RestClient client = requireClient();
        try {
            String raw = client.get()
                    .uri("/audio-tracks")
                    .headers(this::applyToken)
                    .retrieve()
                    .body(String.class);
            if (raw == null || raw.isBlank()) {
                return List.of();
            }
            JsonNode root = objectMapper.readTree(raw);
            JsonNode items = root.isArray() ? root : root.path("items");
            if (!items.isArray()) {
                return List.of();
            }
            List<AudioTrack> tracks = new ArrayList<>();
            for (JsonNode node : items) {
                tracks.add(new AudioTrack(
                        node.path("id").asText(""),
                        node.path("label").asText(""),
                        node.path("mood").asText(""),
                        node.path("durationSeconds").asDouble(0.0),
                        node.path("license").asText("")));
            }
            return tracks;
        } catch (RestClientResponseException ex) {
            throw new VideoRendererUnavailableException(
                    "video-renderer returned HTTP " + ex.getStatusCode().value() + " for /audio-tracks.", ex);
        } catch (Exception ex) {
            throw new VideoRendererUnavailableException(
                    "video-renderer is unreachable at " + baseUrl + " (" + SecretRedactor.redact(ex.getMessage()) + ").",
                    ex);
        }
    }

    public RenderReelResponse renderReel(RenderReelRequest request) {
        RestClient client = requireClient();
        String payloadJson;
        try {
            payloadJson = objectMapper.writeValueAsString(request);
        } catch (Exception ex) {
            throw new IllegalArgumentException("Failed to serialize video-renderer render request.", ex);
        }

        for (int attempt = 1; attempt <= 2; attempt++) {
            try {
                String raw = client.post()
                        .uri("/render-reel")
                        .contentType(MediaType.APPLICATION_JSON)
                        .headers(this::applyToken)
                        .body(payloadJson)
                        .retrieve()
                        .body(String.class);
                if (raw == null || raw.isBlank()) {
                    throw new IllegalStateException("video-renderer returned an empty response body.");
                }
                return parseRenderResponse(raw);
            } catch (RestClientResponseException ex) {
                int status = ex.getStatusCode().value();
                String detail = extractErrorDetail(ex.getResponseBodyAsString());
                if (status == HttpStatus.TOO_MANY_REQUESTS.value()) {
                    if (attempt == 1) {
                        log.warn("video-renderer is busy (429); retrying once after {}ms", busyRetryDelayMs);
                        sleeper.accept(busyRetryDelayMs);
                        continue;
                    }
                    throw new VideoRendererUnavailableException(
                            "video-renderer remained busy (HTTP 429) after retry: " + detail, ex);
                }
                if (status == HttpStatus.BAD_REQUEST.value()) {
                    throw new IllegalArgumentException("video-renderer rejected render request: " + detail, ex);
                }
                throw new VideoRendererUnavailableException(
                        "video-renderer failed with HTTP " + status + ": " + detail, ex);
            } catch (IllegalArgumentException | VideoRendererUnavailableException ex) {
                throw ex;
            } catch (Exception ex) {
                throw new VideoRendererUnavailableException(
                        "video-renderer is unreachable at " + baseUrl + " ("
                                + SecretRedactor.redact(ex.getMessage()) + ").",
                        ex);
            }
        }
        throw new VideoRendererUnavailableException("video-renderer remained busy (HTTP 429) after retry.");
    }

    public void downloadArtifact(String renderId, Path targetFile) {
        streamToFile("/artifacts/" + renderId, targetFile, "artifact");
    }

    public boolean downloadCover(String renderId, Path targetFile) {
        try {
            streamToFile("/artifacts/" + renderId + "/cover", targetFile, "cover");
            return true;
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() == HttpStatus.NOT_FOUND.value()) {
                return false;
            }
            throw ex;
        }
    }

    private void streamToFile(String path, Path targetFile, String kind) {
        RestClient client = requireClient();
        try {
            client.get()
                    .uri(path)
                    .headers(this::applyToken)
                    .exchange((req, res) -> {
                        if (res.getStatusCode().isError()) {
                            throw new RestClientResponseException(
                                    "video-renderer failed to stream " + kind,
                                    res.getStatusCode(),
                                    res.getStatusText(),
                                    res.getHeaders(),
                                    null,
                                    null);
                        }
                        try (InputStream in = res.getBody()) {
                            Files.copy(in, targetFile, StandardCopyOption.REPLACE_EXISTING);
                        }
                        return null;
                    });
        } catch (RestClientResponseException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new VideoRendererUnavailableException(
                    "video-renderer failed streaming " + kind + " from " + path + ": "
                            + SecretRedactor.redact(ex.getMessage()),
                    ex);
        }
    }

    public void deleteArtifact(String renderId) {
        if (restClient == null || renderId == null || renderId.isBlank()) {
            return;
        }
        try {
            restClient.delete()
                    .uri("/artifacts/" + renderId)
                    .headers(this::applyToken)
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() == HttpStatus.NOT_FOUND.value()) {
                return;
            }
            log.warn("Best-effort video-renderer artifact cleanup failed for {} (HTTP {})",
                    renderId, ex.getStatusCode().value());
        } catch (Exception ex) {
            log.warn("Best-effort video-renderer artifact cleanup failed for {}: {}",
                    renderId, SecretRedactor.redact(ex.getMessage()));
        }
    }

    public VideoProbe probeFile(Path mp4File) {
        RestClient client = requireClient();
        try {
            HttpHeaders partHeaders = new HttpHeaders();
            partHeaders.setContentType(MediaType.parseMediaType("video/mp4"));
            MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
            body.add("file", new HttpEntity<>(new FileSystemResource(mp4File) {
                @Override
                public String getFilename() {
                    return mp4File.getFileName() != null ? mp4File.getFileName().toString() : "upload.mp4";
                }
            }, partHeaders));

            String raw = client.post()
                    .uri("/probe")
                    .contentType(MediaType.MULTIPART_FORM_DATA)
                    .headers(this::applyToken)
                    .body(body)
                    .retrieve()
                    .body(String.class);
            if (raw == null || raw.isBlank()) {
                throw new IllegalArgumentException("video-renderer /probe returned an empty response.");
            }
            return parseProbe(objectMapper.readTree(raw));
        } catch (RestClientResponseException ex) {
            int status = ex.getStatusCode().value();
            String detail = extractErrorDetail(ex.getResponseBodyAsString());
            if (status == HttpStatus.BAD_REQUEST.value()) {
                throw new IllegalArgumentException("MP4 probe validation failed: " + detail, ex);
            }
            throw new VideoRendererUnavailableException(
                    "video-renderer /probe failed with HTTP " + status + ": " + detail, ex);
        } catch (IllegalArgumentException | VideoRendererUnavailableException ex) {
            throw ex;
        } catch (IOException ex) {
            throw new IllegalArgumentException("Failed to parse video-renderer /probe response.", ex);
        } catch (Exception ex) {
            throw new VideoRendererUnavailableException(
                    "video-renderer is unreachable at " + baseUrl + " ("
                            + SecretRedactor.redact(ex.getMessage()) + ").",
                    ex);
        }
    }

    public VideoProbe probeUrl(String httpsUrl) {
        RestClient client = requireClient();
        try {
            String jsonBody = objectMapper.writeValueAsString(Map.of("url", httpsUrl));
            String raw = client.post()
                    .uri("/probe")
                    .contentType(MediaType.APPLICATION_JSON)
                    .headers(this::applyToken)
                    .body(jsonBody)
                    .retrieve()
                    .body(String.class);
            if (raw == null || raw.isBlank()) {
                throw new IllegalArgumentException("video-renderer /probe returned an empty response.");
            }
            return parseProbe(objectMapper.readTree(raw));
        } catch (RestClientResponseException ex) {
            int status = ex.getStatusCode().value();
            String detail = extractErrorDetail(ex.getResponseBodyAsString());
            if (status == HttpStatus.BAD_REQUEST.value()) {
                throw new IllegalArgumentException("MP4 probe validation failed: " + detail, ex);
            }
            throw new VideoRendererUnavailableException(
                    "video-renderer /probe failed with HTTP " + status + ": " + detail, ex);
        } catch (IllegalArgumentException | VideoRendererUnavailableException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new VideoRendererUnavailableException(
                    "video-renderer is unreachable at " + baseUrl + " ("
                            + SecretRedactor.redact(ex.getMessage()) + ").",
                    ex);
        }
    }

    private RenderReelResponse parseRenderResponse(String raw) throws IOException {
        JsonNode root = objectMapper.readTree(raw);
        String renderId = root.path("renderId").asText("");
        if (renderId.isBlank()) {
            throw new IllegalStateException("video-renderer response is missing 'renderId'.");
        }
        String artifactUrl = root.path("artifactUrl").asText("/artifacts/" + renderId);
        String coverUrl = root.hasNonNull("coverUrl") ? root.path("coverUrl").asText() : null;
        VideoProbe probe = parseProbe(root.path("probe"));
        long renderDurationMs = root.path("renderDurationMs").asLong(0L);
        String audioTrackUsed = root.path("audioTrackUsed").asText("silent");
        return new RenderReelResponse(renderId, artifactUrl, coverUrl, probe, renderDurationMs, audioTrackUsed);
    }

    private VideoProbe parseProbe(JsonNode node) {
        if (node == null || node.isMissingNode() || node.isNull()) {
            throw new IllegalArgumentException("video-renderer response is missing 'probe' metadata.");
        }
        return new VideoProbe(
                node.path("width").asInt(0),
                node.path("height").asInt(0),
                node.path("durationSeconds").asDouble(0.0),
                node.path("videoCodec").asText(null),
                node.path("audioCodec").asText(null),
                node.path("pixFmt").asText(null),
                node.path("frameRate").asDouble(0.0),
                node.path("fileSizeBytes").asLong(0L),
                node.path("hasFastStart").asBoolean(false));
    }

    private String extractErrorDetail(String responseBody) {
        if (responseBody == null || responseBody.isBlank()) {
            return "unknown error";
        }
        try {
            JsonNode node = objectMapper.readTree(responseBody);
            if (node.hasNonNull("error")) {
                return SecretRedactor.redact(node.get("error").asText());
            }
        } catch (Exception ignored) {
            // Fall through to raw redacted body
        }
        String trimmed = responseBody.trim();
        return SecretRedactor.redact(trimmed.length() > 300 ? trimmed.substring(0, 300) : trimmed);
    }

    public record RenderReelRequest(
            String html,
            List<String> slideIds,
            String outroHtml,
            List<Double> sceneDurationsSeconds,
            String transition,
            String audioTrackId,
            int fps,
            long maxBytes) {
    }

    public record RenderReelResponse(
            String renderId,
            String artifactUrl,
            String coverUrl,
            VideoProbe probe,
            long renderDurationMs,
            String audioTrackUsed) {
    }
}
