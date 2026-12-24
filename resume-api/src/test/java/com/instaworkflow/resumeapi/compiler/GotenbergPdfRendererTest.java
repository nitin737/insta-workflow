package com.instaworkflow.resumeapi.compiler;

import com.instaworkflow.resumeapi.exception.PdfRenderException;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.reactive.function.client.ClientRequest;
import org.springframework.web.reactive.function.client.ClientResponse;
import org.springframework.web.reactive.function.client.ExchangeFunction;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Mono;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

class GotenbergPdfRendererTest {

    @Test
    void throwsWhenDisabled() {
        GotenbergPdfRenderer renderer = new GotenbergPdfRenderer(
                WebClient.builder(), "http://localhost:3000", false, Duration.ofSeconds(5));

        PdfRenderException ex = assertThrows(PdfRenderException.class,
                () -> renderer.render("<html><body>Hello</body></html>"));
        assertTrue(ex.getMessage().contains("disabled"));
        assertFalse(renderer.checkHealth());
    }

    @Test
    void throwsWhenHtmlIsBlank() {
        GotenbergPdfRenderer renderer = new GotenbergPdfRenderer(
                WebClient.builder(), "http://localhost:3000", true, Duration.ofSeconds(5));

        assertThrows(PdfRenderException.class, () -> renderer.render("   "));
    }

    @Test
    void postsMultipartRequestAndReturnsPdfBytes() {
        byte[] expectedPdf = "%PDF-1.4 fake".getBytes(StandardCharsets.UTF_8);
        AtomicReference<ClientRequest> captured = new AtomicReference<>();

        ExchangeFunction exchange = request -> {
            captured.set(request);
            return Mono.just(ClientResponse.create(HttpStatus.OK)
                    .header(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_PDF_VALUE)
                    .body(new String(expectedPdf, StandardCharsets.UTF_8))
                    .build());
        };

        GotenbergPdfRenderer renderer = new GotenbergPdfRenderer(
                WebClient.builder().exchangeFunction(exchange),
                "http://gotenberg:3000",
                true,
                Duration.ofSeconds(5));

        byte[] result = renderer.render("<html><body>Resume</body></html>", Map.of("pageSize", "A4"));

        assertArrayEquals(expectedPdf, result);
        assertNotNull(captured.get());
        assertEquals("http://gotenberg:3000/forms/chromium/convert/html", captured.get().url().toString());
        assertTrue(captured.get().headers().getContentType().isCompatibleWith(MediaType.MULTIPART_FORM_DATA));
    }

    @Test
    void mapsHttpErrorToPdfRenderException() {
        ExchangeFunction exchange = request -> Mono.just(ClientResponse.create(HttpStatus.INTERNAL_SERVER_ERROR)
                .header(HttpHeaders.CONTENT_TYPE, MediaType.TEXT_PLAIN_VALUE)
                .body("chromium crashed")
                .build());

        GotenbergPdfRenderer renderer = new GotenbergPdfRenderer(
                WebClient.builder().exchangeFunction(exchange),
                "http://gotenberg:3000",
                true,
                Duration.ofSeconds(5));

        PdfRenderException ex = assertThrows(PdfRenderException.class,
                () -> renderer.render("<html><body>Resume</body></html>"));
        assertTrue(ex.getMessage().contains("500"));
        assertTrue(ex.getMessage().contains("chromium crashed"));
    }

    @Test
    void checkHealthReturnsTrueWhenUp() {
        ExchangeFunction exchange = request -> Mono.just(ClientResponse.create(HttpStatus.OK)
                .header(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE)
                .body("{\"status\":\"up\"}")
                .build());

        GotenbergPdfRenderer renderer = new GotenbergPdfRenderer(
                WebClient.builder().exchangeFunction(exchange),
                "http://gotenberg:3000",
                true,
                Duration.ofSeconds(5));

        assertTrue(renderer.checkHealth());
    }
}
