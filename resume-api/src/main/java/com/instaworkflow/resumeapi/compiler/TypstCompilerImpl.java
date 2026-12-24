package com.instaworkflow.resumeapi.compiler;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.resumeapi.exception.TypstCompilationException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Collections;
import java.util.Comparator;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;

@Component
public class TypstCompilerImpl implements TypstCompiler {

    private static final Logger log = LoggerFactory.getLogger(TypstCompilerImpl.class);

    private final String typstCommand;
    private final Duration timeout;
    private final ObjectMapper objectMapper;

    public TypstCompilerImpl(
            @Value("${resume.typst.command:typst}") String typstCommand,
            @Value("${resume.typst.timeout:15s}") Duration timeout,
            ObjectMapper objectMapper) {
        this.typstCommand = typstCommand;
        this.timeout = timeout != null ? timeout : Duration.ofSeconds(15);
        this.objectMapper = objectMapper;
    }

    @Override
    public byte[] compile(String typstTemplate, String dataJson, Map<String, String> theme) {
        Path tempDir = null;
        try {
            tempDir = Files.createTempDirectory("resume-typst-");
            Path templateFile = tempDir.resolve("template.typ");
            Path dataFile = tempDir.resolve("data.json");
            Path themeFile = tempDir.resolve("theme.json");
            Path pdfFile = tempDir.resolve("resume.pdf");

            Files.writeString(templateFile, typstTemplate, StandardCharsets.UTF_8);
            Files.writeString(dataFile, dataJson != null ? dataJson : "{}", StandardCharsets.UTF_8);
            String themeJson = objectMapper.writeValueAsString(theme != null ? theme : Collections.emptyMap());
            Files.writeString(themeFile, themeJson, StandardCharsets.UTF_8);

            ProcessBuilder pb = new ProcessBuilder(
                    typstCommand,
                    "compile",
                    "--root", tempDir.toString(),
                    templateFile.toString(),
                    pdfFile.toString()
            );
            pb.directory(tempDir.toFile());
            pb.redirectErrorStream(true);

            Process process = pb.start();
            CompletableFuture<String> outputFuture = CompletableFuture.supplyAsync(() -> {
                try {
                    return new String(process.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
                } catch (IOException e) {
                    return "";
                }
            });
            boolean finished = process.waitFor(timeout.toMillis(), TimeUnit.MILLISECONDS);
            if (!finished) {
                process.destroyForcibly();
                throw new TypstCompilationException("Typst compilation timed out after " + timeout.toSeconds() + "s");
            }
            String output = outputFuture.getNow("");
            if (process.exitValue() != 0) {
                String diagnostic = output.isBlank() ? "Unknown Typst error (exit code " + process.exitValue() + ")" : output.trim();
                throw new TypstCompilationException("Typst compilation failed: " + diagnostic);
            }
            if (!Files.exists(pdfFile)) {
                throw new TypstCompilationException("Typst exited with 0 but did not produce resume.pdf");
            }
            return Files.readAllBytes(pdfFile);
        } catch (TypstCompilationException e) {
            throw e;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new TypstCompilationException("Typst compilation interrupted: " + e.getMessage(), e);
        } catch (IOException e) {
            throw new TypstCompilationException("Typst compilation failed: " + e.getMessage(), e);
        } finally {
            deleteRecursively(tempDir);
        }
    }

    @Override
    public boolean isAvailable() {
        try {
            Process process = new ProcessBuilder(typstCommand, "--version")
                    .redirectErrorStream(true)
                    .redirectOutput(ProcessBuilder.Redirect.DISCARD)
                    .start();
            boolean finished = process.waitFor(5, TimeUnit.SECONDS);
            if (!finished) {
                process.destroyForcibly();
                return false;
            }
            return process.exitValue() == 0;
        } catch (Exception e) {
            log.debug("Typst binary check failed for '{}': {}", typstCommand, e.getMessage());
            return false;
        }
    }

    private void deleteRecursively(Path dir) {
        if (dir == null || !Files.exists(dir)) {
            return;
        }
        try (Stream<Path> pathStream = Files.walk(dir)) {
            pathStream.sorted(Comparator.reverseOrder())
                    .map(Path::toFile)
                    .forEach(File::delete);
        } catch (IOException e) {
            log.warn("Failed to clean up Typst temp directory '{}': {}", dir, e.getMessage());
        }
    }
}
