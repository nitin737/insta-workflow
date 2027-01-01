package com.instaworkflow.api.service.storage;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;

@Service
@ConditionalOnProperty(name = "app.render.use-cloudinary", havingValue = "false", matchIfMissing = true)
public class LocalStorageService implements StorageService {

    @Override
    public String saveImage(byte[] imageBytes, String fileName) throws Exception {
        String ext = isJpeg(imageBytes) ? ".jpg" : ".png";
        return writeFile(imageBytes, fileName + ext);
    }

    @Override
    public String savePdf(byte[] pdfBytes, String fileName) throws Exception {
        return writeFile(pdfBytes, fileName + ".pdf");
    }

    @Override
    public String saveVideo(Path localFile, String fileName) throws Exception {
        Path outputDir = Paths.get("output");
        if (!Files.exists(outputDir)) {
            Files.createDirectories(outputDir);
        }
        Path outputPath = outputDir.resolve(fileName + ".mp4");
        Files.copy(localFile, outputPath, StandardCopyOption.REPLACE_EXISTING);
        return outputPath.toAbsolutePath().toString();
    }

    @Override
    public void deleteImage(String fileName) throws Exception {
        Path outputDir = Paths.get("output");
        Files.deleteIfExists(outputDir.resolve(fileName + ".png"));
        Files.deleteIfExists(outputDir.resolve(fileName + ".jpg"));
    }

    @Override
    public void deletePdf(String fileName) throws Exception {
        Path outputDir = Paths.get("output");
        Files.deleteIfExists(outputDir.resolve(fileName + ".pdf"));
    }

    @Override
    public void deleteVideo(String fileName) throws Exception {
        Path outputDir = Paths.get("output");
        Files.deleteIfExists(outputDir.resolve(fileName + ".mp4"));
    }

    private static boolean isJpeg(byte[] bytes) {
        return bytes != null && bytes.length >= 3
                && (bytes[0] & 0xFF) == 0xFF
                && (bytes[1] & 0xFF) == 0xD8
                && (bytes[2] & 0xFF) == 0xFF;
    }

    private String writeFile(byte[] bytes, String fullName) throws Exception {
        Path outputDir = Paths.get("output");
        if (!Files.exists(outputDir)) {
            Files.createDirectories(outputDir);
        }
        Path outputPath = outputDir.resolve(fullName);
        Files.write(outputPath, bytes);
        return outputPath.toAbsolutePath().toString();
    }
}
