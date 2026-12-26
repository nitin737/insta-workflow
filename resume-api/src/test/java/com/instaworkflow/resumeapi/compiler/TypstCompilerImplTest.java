package com.instaworkflow.resumeapi.compiler;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.resumeapi.exception.TypstCompilationException;
import org.junit.jupiter.api.Test;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;

class TypstCompilerImplTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    void throwsTypstCompilationExceptionAndCleansTempDirOnFailure() throws Exception {
        Path tmpRoot = Path.of(System.getProperty("java.io.tmpdir"));
        Set<Path> before = listTypstTempDirs(tmpRoot);

        TypstCompilerImpl compiler = new TypstCompilerImpl(
                "nonexistent-typst-binary-for-test", Duration.ofSeconds(5), objectMapper);

        assertThrows(TypstCompilationException.class,
                () -> compiler.compile("invalid typst", "{\"basics\":{}}", Map.of("pageSize", "A4")));

        Set<Path> after = listTypstTempDirs(tmpRoot);
        assertEquals(before, after, "Temp directory must be cleaned up on failure");
    }

    @Test
    void isAvailableReturnsFalseForMissingBinary() {
        TypstCompilerImpl compiler = new TypstCompilerImpl(
                "nonexistent-typst-binary-for-test", Duration.ofSeconds(5), objectMapper);

        assertFalse(compiler.isAvailable());
    }

    private Set<Path> listTypstTempDirs(Path tmpRoot) throws Exception {
        try (Stream<Path> paths = Files.list(tmpRoot)) {
            return paths
                    .filter(p -> p.getFileName().toString().startsWith("resume-typst-"))
                    .collect(Collectors.toSet());
        }
    }
}
