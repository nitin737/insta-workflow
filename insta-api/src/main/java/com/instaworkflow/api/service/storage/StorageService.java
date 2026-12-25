package com.instaworkflow.api.service.storage;

public interface StorageService {
    String saveImage(byte[] imageBytes, String fileName) throws Exception;

    default String savePdf(byte[] pdfBytes, String fileName) throws Exception {
        return saveImage(pdfBytes, fileName);
    }

    default void deleteImage(String fileName) throws Exception {
        // Optional best-effort cleanup hook for implementations that persist uploaded assets
    }
}
