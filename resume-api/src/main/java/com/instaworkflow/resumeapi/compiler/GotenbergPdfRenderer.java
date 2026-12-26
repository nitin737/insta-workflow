package com.instaworkflow.resumeapi.compiler;

import com.instaworkflow.resumeapi.exception.PdfRenderException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.MediaType;
import org.springframework.http.client.MultipartBodyBuilder;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.BodyInserters;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientResponseException;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Collections;
import java.util.Map;

/**
 * Renders HTML5/CSS documents to PDF via a Gotenberg 8 Chromium sidecar.
 */
@Component
public class GotenbergPdfRenderer {

    private static final Logger log = LoggerFactory.getLogger(GotenbergPdfRenderer.class);
    private static final String CONVERT_HTML_PATH = "/forms/chromium/convert/html";

    private final WebClient webClient;
    private final boolean enabled;
    private final Duration timeout;

    public GotenbergPdfRenderer(
            WebClient.Builder webClientBuilder,
            @Value("${resume.gotenberg.url:http://localhost:3000}") String gotenbergUrl,
            @Value("${resume.gotenberg.enabled:false}") boolean enabled,
            @Value("${resume.gotenberg.timeout:30s}") Duration timeout) {
        this.webClient = webClientBuilder.baseUrl(gotenbergUrl).build();
        this.enabled = enabled;
        this.timeout = timeout != null ? timeout : Duration.ofSeconds(30);
    }

    public byte[] render(String html) {
        return render(html, Collections.emptyMap());
    }

    public byte[] render(String html, Map<String, String> theme) {
        if (!enabled) {
            throw new PdfRenderException("Gotenberg rendering engine is disabled (resume.gotenberg.enabled=false)");
        }
        if (html == null || html.isBlank()) {
            throw new PdfRenderException("Cannot render empty HTML content via Gotenberg");
        }

        String pageSize = theme != null ? theme.getOrDefault("pageSize", "LETTER") : "LETTER";
        boolean isA4 = "A4".equalsIgnoreCase(pageSize);
        String paperWidth = isA4 ? "8.27" : "8.5";
        String paperHeight = isA4 ? "11.69" : "11";

        MultipartBodyBuilder bodyBuilder = new MultipartBodyBuilder();
        ByteArrayResource htmlResource = new ByteArrayResource(html.getBytes(StandardCharsets.UTF_8)) {
            @Override
            public String getFilename() {
                return "index.html";
            }
        };
        bodyBuilder.part("files", htmlResource, MediaType.TEXT_HTML);
        bodyBuilder.part("paperWidth", paperWidth);
        bodyBuilder.part("paperHeight", paperHeight);
        bodyBuilder.part("marginTop", "0");
        bodyBuilder.part("marginBottom", "0");
        bodyBuilder.part("marginLeft", "0");
        bodyBuilder.part("marginRight", "0");
        bodyBuilder.part("printBackground", "true");
        bodyBuilder.part("preferCssPageSize", "true");

        try {
            byte[] pdf = webClient.post()
                    .uri(CONVERT_HTML_PATH)
                    .contentType(MediaType.MULTIPART_FORM_DATA)
                    .body(BodyInserters.fromMultipartData(bodyBuilder.build()))
                    .retrieve()
                    .bodyToMono(byte[].class)
                    .block(timeout);

            if (pdf == null || pdf.length == 0) {
                throw new PdfRenderException("Gotenberg returned an empty PDF response");
            }
            return pdf;
        } catch (PdfRenderException e) {
            throw e;
        } catch (WebClientResponseException e) {
            String details = e.getResponseBodyAsString();
            log.error("Gotenberg returned HTTP {}: {}", e.getStatusCode(), details);
            throw new PdfRenderException("Gotenberg PDF render failed (HTTP " + e.getStatusCode().value() + "): " + details, e);
        } catch (Exception e) {
            log.error("Gotenberg PDF render error: {}", e.getMessage(), e);
            throw new PdfRenderException("Gotenberg PDF render failed: " + e.getMessage(), e);
        }
    }

    public boolean isEnabled() {
        return enabled;
    }

    public boolean checkHealth() {
        if (!enabled) {
            return false;
        }
        try {
            String body = webClient.get()
                    .uri("/health")
                    .retrieve()
                    .bodyToMono(String.class)
                    .block(Duration.ofSeconds(5));
            return body != null && body.contains("\"status\":\"up\"");
        } catch (Exception e) {
            log.debug("Gotenberg health check failed: {}", e.getMessage());
            return false;
        }
    }
}
