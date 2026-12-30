package com.instaworkflow.api.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.dto.CarouselData;
import com.instaworkflow.api.dto.MediaFormat;
import com.instaworkflow.api.dto.SlideBlock;
import com.instaworkflow.api.service.storage.StorageService;
import com.microsoft.playwright.Browser;
import com.microsoft.playwright.BrowserType;
import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.Playwright;
import com.microsoft.playwright.options.ScreenshotType;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.util.MimeTypeUtils;
import org.springframework.web.client.RestClient;
import org.thymeleaf.TemplateEngine;
import org.thymeleaf.context.Context;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.function.IntFunction;
import java.util.stream.Collectors;

@Service
public class RenderingService {

    private static final Logger log = LoggerFactory.getLogger(RenderingService.class);

    private static final int VIEWPORT_WIDTH = 1080;
    private static final int VIEWPORT_HEIGHT = 1080;
    public static final int MAX_JPEG_BYTES = 8 * 1024 * 1024;
    static final int[] JPEG_QUALITY_STEPS = {90, 80, 70, 60, 50, 40, 30};
    private static final String DEFAULT_TEMPLATE = "v1";

    private final TemplateEngine templateEngine;
    private final StorageService storageService;
    private final VisionQaService visionQaService;
    private final RestClient rendererClient;
    private final String rendererUrl;
    private final String fallbackBaseUrl;
    private final boolean exportPdfByDefault;
    private final ObjectMapper objectMapper = new ObjectMapper();

    private final Object browserLock = new Object();
    private Playwright playwright;
    private Browser browser;

    @Autowired
    public RenderingService(
            TemplateEngine templateEngine,
            StorageService storageService,
            VisionQaService visionQaService,
            @Value("${app.renderer.url:}") String rendererUrl,
            @Value("${server.port:8081}") int serverPort,
            @Value("${app.render.export-pdf:false}") boolean exportPdfByDefault) {
        this.templateEngine = templateEngine;
        this.storageService = storageService;
        this.visionQaService = visionQaService;
        this.rendererUrl = rendererUrl != null ? rendererUrl.trim() : "";
        this.fallbackBaseUrl = "http://localhost:" + serverPort + "/";
        this.exportPdfByDefault = exportPdfByDefault;

        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(2000);
        factory.setReadTimeout(10000);
        this.rendererClient = this.rendererUrl.isEmpty()
                ? null
                : RestClient.builder().baseUrl(this.rendererUrl).requestFactory(factory).build();
    }

    public RenderingService(TemplateEngine templateEngine, StorageService storageService) {
        this(templateEngine, storageService, null, "", 8081, false);
    }

    public List<String> renderCarousel(CarouselData data, String templateName) {
        return renderCarousel(data, templateName, null, null);
    }

    public List<String> renderCarousel(CarouselData data, String templateName, String pillar, String tone) {
        return renderCarouselWithArtifacts(data, templateName, pillar, tone, exportPdfByDefault).imageUrls();
    }

    public RenderArtifacts renderCarouselWithArtifacts(
            CarouselData data, String templateName, String pillar, String tone, boolean exportPdf) {
        var runId = UUID.randomUUID().toString().substring(0, 8);
        log.info("Starting carousel rendering with runId: {}", runId);

        var baseTemplate = (templateName != null && !templateName.isBlank()) ? templateName : DEFAULT_TEMPLATE;
        var safeTopic = data.topic() != null
                ? data.topic().replaceAll("[^a-zA-Z0-9-_]", "").toLowerCase()
                : "topic";
        if (safeTopic.isBlank()) {
            safeTopic = "topic";
        }
        boolean hasVariableSlides = data.slides() != null && !data.slides().isEmpty();

        if (hasVariableSlides && rendererClient == null) {
            throw new IllegalStateException(
                    "SSR renderer is unreachable (app.renderer.url is not configured); cannot render variable-length slides[] deck.");
        }

        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            SidecarRenderResponse sidecarHtml = tryRenderViaSidecar(
                    data, baseTemplate, pillar, tone, "carousel", hasVariableSlides);
            SidecarRenderResponse pdfHtml = exportPdf
                    ? tryRenderViaSidecar(data, baseTemplate, pillar, tone, "pdf", hasVariableSlides)
                    : null;

            var uploadTasks = new ArrayList<Future<String>>();
            byte[] firstSlideBytes = null;
            byte[] pdfBytes = null;

            synchronized (browserLock) {
                Browser activeBrowser = getOrLaunchBrowser();
                try (var context = activeBrowser.newContext(new Browser.NewContextOptions()
                        .setViewportSize(VIEWPORT_WIDTH, VIEWPORT_HEIGHT));
                        var page = context.newPage()) {

                    if (sidecarHtml != null && sidecarHtml.html() != null && sidecarHtml.slideIds() != null) {
                        log.info("Rendering {} slides via SSR sidecar in single-pass mode", sidecarHtml.slideIds().size());
                        page.setContent(sidecarHtml.html());
                        page.waitForLoadState();

                        for (int i = 0; i < sidecarHtml.slideIds().size(); i++) {
                            int slideNumber = i + 1;
                            String slideId = sidecarHtml.slideIds().get(i);
                            byte[] screenshotBytes = captureSlideWithOverflowQa(page, "#" + slideId, slideNumber);
                            if (i == 0) {
                                firstSlideBytes = screenshotBytes;
                            }
                            String fileName = "%s_slide_%d_%s".formatted(safeTopic, slideNumber, runId);
                            uploadTasks.add(executor.submit(() -> storageService.saveImage(screenshotBytes, fileName)));
                        }
                    } else {
                        var slides = Arrays.asList(
                                data.slide1(),
                                data.slide2(),
                                data.slide3(),
                                data.slide4(),
                                data.slide5());

                        for (int i = 0; i < slides.size(); i++) {
                            int slideNumber = i + 1;
                            var slideData = slides.get(i);
                            if (slideData == null) {
                                log.warn("No data for slide {}, skipping.", slideNumber);
                                continue;
                            }
                            byte[] screenshotBytes = renderThymeleafSlideToBytes(page, data, slideData, slideNumber, baseTemplate);
                            if (i == 0) {
                                firstSlideBytes = screenshotBytes;
                            }
                            String fileName = "%s_slide_%d_%s".formatted(safeTopic, slideNumber, runId);
                            uploadTasks.add(executor.submit(() -> storageService.saveImage(screenshotBytes, fileName)));
                        }
                    }

                    if (pdfHtml != null && pdfHtml.html() != null) {
                        page.setContent(pdfHtml.html());
                        page.waitForLoadState();
                        pdfBytes = page.pdf(new Page.PdfOptions()
                                .setWidth("1080px")
                                .setHeight("1080px")
                                .setPrintBackground(true));
                    }
                }
            }

            String pdfUrl = pdfBytes != null
                    ? storageService.savePdf(pdfBytes, "%s_carousel_%s".formatted(safeTopic, runId))
                    : null;

            VisionQaService.QaReport qaReport = (visionQaService != null && firstSlideBytes != null)
                    ? visionQaService.inspectSlide(firstSlideBytes, 1)
                    : new VisionQaService.QaReport(100, "Vision QA skipped");

            List<String> urls = uploadTasks.stream()
                    .map(this::getFutureResult)
                    .filter(Objects::nonNull)
                    .collect(Collectors.toList());

            return new RenderArtifacts(urls, pdfUrl, qaReport.score(), qaReport.notes());
        } catch (IllegalStateException e) {
            if (hasVariableSlides) {
                log.error("Variable-length carousel rendering failed for runId: {}: {}", runId, e.getMessage(), e);
                throw e;
            }
            log.error("Carousel rendering process failed for runId: {}", runId, e);
            throw new RuntimeException("Failed to render carousel: " + runId, e);
        } catch (Exception e) {
            log.error("Carousel rendering process failed for runId: {}", runId, e);
            throw new RuntimeException("Failed to render carousel: " + runId, e);
        }
    }

    public RenderArtifacts renderSingleFrameWithArtifacts(
            CarouselData data,
            String templateName,
            String pillar,
            String tone,
            MediaFormat mediaFormat,
            String aspectRatio) {
        if (mediaFormat == null || !mediaFormat.isStaticSingleFrame()) {
            throw new IllegalArgumentException(
                    "renderSingleFrameWithArtifacts requires SINGLE_IMAGE or STORY mediaFormat.");
        }
        String resolvedAspectRatio = MediaFormat.resolveAspectRatio(mediaFormat, aspectRatio);
        int[] dimensions = MediaFormat.dimensionsForAspectRatio(resolvedAspectRatio);
        int width = dimensions[0];
        int height = dimensions[1];

        var runId = UUID.randomUUID().toString().substring(0, 8);
        var baseTemplate = (templateName != null && !templateName.isBlank()) ? templateName : DEFAULT_TEMPLATE;
        var safeTopic = data.topic() != null
                ? data.topic().replaceAll("[^a-zA-Z0-9-_]", "").toLowerCase()
                : "topic";
        if (safeTopic.isBlank()) {
            safeTopic = "topic";
        }
        String rendererFormat = mediaFormat.rendererFormat();
        String failureSubject = mediaFormat.name() + " frame";

        log.info("Starting {} JPEG rendering (aspectRatio={}, viewport={}x{}, runId={})",
                mediaFormat.name(), resolvedAspectRatio, width, height, runId);

        if (rendererClient == null) {
            throw new IllegalStateException(
                    "SSR renderer is unreachable (app.renderer.url is not configured); cannot render " + failureSubject + ".");
        }

        try {
            SidecarRenderResponse sidecarHtml = tryRenderViaSidecar(
                    data, baseTemplate, pillar, tone, rendererFormat, resolvedAspectRatio, true, failureSubject);
            byte[] jpegBytes;
            synchronized (browserLock) {
                Browser activeBrowser = getOrLaunchBrowser();
                try (var context = activeBrowser.newContext(new Browser.NewContextOptions()
                        .setViewportSize(width, height));
                        var page = context.newPage()) {

                    String slideId = sidecarHtml.slideIds().get(0);
                    page.setContent(sidecarHtml.html());
                    page.waitForLoadState();

                    jpegBytes = captureSingleFrameJpeg(page, "#" + slideId, mediaFormat);
                }
            }
            String fileName = "%s_%s_%s".formatted(safeTopic, rendererFormat, runId);
            String imageUrl = storageService.saveImage(jpegBytes, fileName);
            VisionQaService.QaReport qaReport = (visionQaService != null)
                    ? visionQaService.inspectSlide(
                            jpegBytes, 1, mediaFormat, resolvedAspectRatio, MimeTypeUtils.IMAGE_JPEG)
                    : null;
            if (qaReport == null) {
                qaReport = new VisionQaService.QaReport(100, "Vision QA skipped");
            }
            return new RenderArtifacts(
                    List.of(imageUrl),
                    null,
                    qaReport.score(),
                    qaReport.notes());
        } catch (IllegalStateException e) {
            log.error("{} rendering failed for runId: {}: {}", mediaFormat.name(), runId, e.getMessage(), e);
            throw e;
        } catch (Exception e) {
            log.error("{} rendering failed for runId: {}", mediaFormat.name(), runId, e);
            throw new RuntimeException("Failed to render " + mediaFormat.name() + ": " + runId, e);
        }
    }

    private byte[] captureSingleFrameJpeg(Page page, String selector, MediaFormat mediaFormat) {
        applyOverflowQa(page, selector, 1);
        Locator slideLocator = page.locator(selector);
        slideLocator.scrollIntoViewIfNeeded();
        return captureJpegWithinLimit(
                quality -> slideLocator.screenshot(new Locator.ScreenshotOptions()
                        .setType(ScreenshotType.JPEG)
                        .setQuality(quality)),
                mediaFormat);
    }

    public static byte[] captureJpegWithinLimit(IntFunction<byte[]> screenshotByQuality, MediaFormat mediaFormat) {
        int lastQuality = JPEG_QUALITY_STEPS[JPEG_QUALITY_STEPS.length - 1];
        byte[] lastBytes = null;
        for (int quality : JPEG_QUALITY_STEPS) {
            byte[] candidate = screenshotByQuality.apply(quality);
            if (candidate != null && candidate.length > 0 && candidate.length <= MAX_JPEG_BYTES) {
                return candidate;
            }
            lastQuality = quality;
            lastBytes = candidate;
            log.info("Rendered {} JPEG at quality {} exceeds 8 MB ({} bytes); stepping quality down",
                    mediaFormat.name(), quality, candidate != null ? candidate.length : 0);
        }
        int finalSize = lastBytes != null ? lastBytes.length : 0;
        if (finalSize == 0) {
            throw new IllegalStateException(
                    "Rendered " + mediaFormat.name() + " JPEG capture produced empty bytes.");
        }
        throw new IllegalStateException(
                "Rendered " + mediaFormat.name() + " JPEG exceeds Instagram's 8 MB limit even at minimum quality ("
                        + lastQuality + "): " + finalSize + " bytes.");
    }

    private SidecarRenderResponse tryRenderViaSidecar(
            CarouselData data, String templateName, String pillar, String tone, String format, boolean requireSidecar) {
        return tryRenderViaSidecar(
                data, templateName, pillar, tone, format, null, requireSidecar, "variable-length slides[] deck");
    }

    private SidecarRenderResponse tryRenderViaSidecar(
            CarouselData data,
            String templateName,
            String pillar,
            String tone,
            String format,
            String aspectRatio,
            boolean requireSidecar,
            String failureSubject) {
        if (rendererClient == null) {
            if (requireSidecar) {
                throw new IllegalStateException(
                        "SSR renderer is unreachable (app.renderer.url is not configured); cannot render "
                                + failureSubject + ".");
            }
            return null;
        }
        try {
            Map<String, Object> body = new HashMap<>();
            body.put("topic", data.topic());
            body.put("pillar", pillar);
            body.put("tone", tone);
            body.put("templateName", templateName);
            body.put("format", format);
            if (aspectRatio != null && !aspectRatio.isBlank()) {
                body.put("aspectRatio", aspectRatio);
            }
            if (data.slides() != null && !data.slides().isEmpty()) {
                List<Object> serializedSlides = new ArrayList<>(data.slides().size());
                var slideWriter = objectMapper.writerFor(SlideBlock.class);
                for (SlideBlock block : data.slides()) {
                    serializedSlides.add(objectMapper.readTree(slideWriter.writeValueAsString(block)));
                }
                body.put("slides", serializedSlides);
            } else {
                body.put("slide1", data.slide1());
                body.put("slide2", data.slide2());
                body.put("slide3", data.slide3());
                body.put("slide4", data.slide4());
                body.put("slide5", data.slide5());
            }

            String payloadJson = objectMapper.writeValueAsString(body);
            String rawResponse = rendererClient.post()
                    .uri("/render")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payloadJson)
                    .retrieve()
                    .body(String.class);
            SidecarRenderResponse response = parseSidecarResponse(rawResponse);

            if (requireSidecar && isInvalidSidecarResponse(response, format)) {
                throw new IllegalStateException(
                        "SSR renderer returned an invalid response at " + rendererUrl
                                + "; cannot render " + failureSubject + ".");
            }
            return response;
        } catch (Exception e) {
            if (requireSidecar) {
                if (e instanceof IllegalStateException ise) {
                    throw ise;
                }
                throw new IllegalStateException(
                        "SSR renderer is unreachable at " + rendererUrl
                                + "; cannot render " + failureSubject + " (" + e.getMessage() + ").",
                        e);
            }
            log.warn("Renderer SSR sidecar unavailable at {} ({}); falling back to Thymeleaf", rendererUrl, e.getMessage());
            return null;
        }
    }

    private SidecarRenderResponse parseSidecarResponse(String rawResponse) throws Exception {
        if (rawResponse == null || rawResponse.isBlank()) {
            return null;
        }
        var node = objectMapper.readTree(rawResponse);
        List<String> slideIds = new ArrayList<>();
        if (node.path("slideIds").isArray()) {
            for (var idNode : node.path("slideIds")) {
                slideIds.add(idNode.asText());
            }
        }
        return new SidecarRenderResponse(
                node.path("html").asText(null),
                node.path("slideCount").asInt(0),
                slideIds);
    }

    private boolean isInvalidSidecarResponse(SidecarRenderResponse response, String format) {
        if (response == null || response.html() == null || response.html().isBlank()) {
            return true;
        }
        return !"pdf".equals(format) && (response.slideIds() == null || response.slideIds().isEmpty());
    }

    private byte[] renderThymeleafSlideToBytes(Page page, CarouselData carouselData, Object slideData, int slideNumber,
            String baseTemplate) {
        var slideTemplate = "%s/slide-%d.template".formatted(baseTemplate, slideNumber);

        var context = new Context();
        context.setVariable("carousel", carouselData);
        context.setVariable("slide", slideData);

        var html = templateEngine.process(slideTemplate, context);

        page.navigate(fallbackBaseUrl);
        page.setContent(html);
        page.waitForLoadState();

        return captureSlideWithOverflowQa(page, "#slide-" + slideNumber, slideNumber);
    }

    private byte[] captureSlideWithOverflowQa(Page page, String selector, int slideNumber) {
        applyOverflowQa(page, selector, slideNumber);
        var slideLocator = page.locator(selector);
        slideLocator.scrollIntoViewIfNeeded();
        return slideLocator.screenshot();
    }

    private void applyOverflowQa(Page page, String selector, int slideNumber) {
        String[][] scaleSteps = {
                {"0.82rem", "0.94"},
                {"0.72rem", "0.86"}
        };

        for (String[] step : scaleSteps) {
            boolean overflows = Boolean.TRUE.equals(page.evaluate("""
                    (sel) => {
                      const root = document.querySelector(sel);
                      if (!root) return false;
                      if (root.scrollHeight > root.clientHeight + 4) return true;
                      const blocks = root.querySelectorAll('.code-block, pre, .slide2-content-split, .s3-content');
                      for (const b of blocks) {
                        if (b.scrollHeight > b.clientHeight + 4) return true;
                      }
                      return false;
                    }
                    """, selector));

            if (!overflows) {
                break;
            }

            log.info("Detected overflow on slide {}; auto-fitting (--code-font-size={}, --body-font-scale={})",
                    slideNumber, step[0], step[1]);
            page.evaluate("""
                    ([sel, codeSize, bodyScale]) => {
                      const root = document.querySelector(sel);
                      if (root) {
                        root.style.setProperty('--code-font-size', codeSize);
                        root.style.setProperty('--body-font-scale', bodyScale);
                      }
                    }
                    """, List.of(selector, step[0], step[1]));
        }
    }

    private Browser getOrLaunchBrowser() {
        synchronized (browserLock) {
            if (browser != null && browser.isConnected()) {
                return browser;
            }
            if (playwright == null) {
                playwright = Playwright.create();
            }
            log.info("Launching warm headless Chromium browser instance");
            browser = playwright.chromium().launch(new BrowserType.LaunchOptions().setHeadless(true));
            return browser;
        }
    }

    @PreDestroy
    public void shutdownBrowser() {
        synchronized (browserLock) {
            try {
                if (browser != null) {
                    browser.close();
                }
            } catch (Exception e) {
                log.debug("Error closing Playwright browser: {}", e.getMessage());
            }
            try {
                if (playwright != null) {
                    playwright.close();
                }
            } catch (Exception e) {
                log.debug("Error closing Playwright: {}", e.getMessage());
            }
        }
    }

    private String getFutureResult(Future<String> future) {
        try {
            return future.get();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            log.error("Image upload task was interrupted", e);
            throw new RuntimeException("Image upload task was interrupted", e);
        } catch (ExecutionException e) {
            log.error("Failed to retrieve saved image url", e);
            throw new RuntimeException("Image upload task failed", e.getCause() != null ? e.getCause() : e);
        }
    }

    public record SidecarRenderResponse(String html, int slideCount, List<String> slideIds) {
    }

    public record RenderArtifacts(List<String> imageUrls, String pdfUrl, int qaScore, String qaNotes) {
    }
}
