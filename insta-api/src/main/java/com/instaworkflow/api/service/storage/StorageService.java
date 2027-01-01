package com.instaworkflow.api.service.storage;

import java.nio.file.Path;

public interface StorageService {
    String saveImage(byte[] imageBytes, String fileName) throws Exception;

    default String savePdf(byte[] pdfBytes, String fileName) throws Exception {
        return saveImage(pdfBytes, fileName);
    }

    default String saveVideo(Path localFile, String fileName) throws Exception {
        throw new UnsupportedOperationException(
                "Streaming video upload is not implemented for " + getClass().getSimpleName());
    }

    default void deleteImage(String fileName) throws Exception {
        // Optional best-effort cleanup hook for implementations that persist uploaded assets
    }

    default void deletePdf(String fileName) throws Exception {
        // Optional best-effort cleanup hook for implementations that persist uploaded PDFs
    }

    default void deleteVideo(String fileName) throws Exception {
        // Optional best-effort cleanup hook for implementations that persist uploaded videos
    }
}
