package com.instaworkflow.api.service.storage;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;

@Service
@ConditionalOnProperty(name = "app.render.use-cloudinary", havingValue = "false", matchIfMissing = true)
public class LocalStorageService implements StorageService {

    @Override
    public String saveImage(byte[] imageBytes, String fileName) throws Exception {
        return writeFile(imageBytes, fileName + ".png");
    }

    @Override
    public String savePdf(byte[] pdfBytes, String fileName) throws Exception {
        return writeFile(pdfBytes, fileName + ".pdf");
    }

    @Override
    public void deleteImage(String fileName) throws Exception {
        Path outputPath = Paths.get("output").resolve(fileName + ".png");
        Files.deleteIfExists(outputPath);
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
