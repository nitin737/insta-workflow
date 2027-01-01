package com.instaworkflow.api.service.storage;

import com.cloudinary.Cloudinary;
import com.cloudinary.utils.ObjectUtils;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

import java.nio.file.Path;
import java.util.Map;

@Service
@ConditionalOnProperty(name = "app.render.use-cloudinary", havingValue = "true")
public class CloudinaryStorageService implements StorageService {

    private final Cloudinary cloudinary;

    public CloudinaryStorageService(Cloudinary cloudinary) {
        this.cloudinary = cloudinary;
    }

    @Override
    public String saveImage(byte[] imageBytes, String fileName) throws Exception {
        Map<?, ?> uploadResult = cloudinary.uploader().upload(imageBytes, ObjectUtils.asMap("public_id", fileName));
        return (String) uploadResult.get("secure_url");
    }

    @Override
    public String savePdf(byte[] pdfBytes, String fileName) throws Exception {
        Map<?, ?> uploadResult = cloudinary.uploader().upload(
                pdfBytes,
                ObjectUtils.asMap("public_id", fileName + ".pdf", "resource_type", "raw"));
        return (String) uploadResult.get("secure_url");
    }

    @Override
    public String saveVideo(Path localFile, String fileName) throws Exception {
        Map<?, ?> uploadResult = cloudinary.uploader().upload(
                localFile.toFile(),
                ObjectUtils.asMap("public_id", fileName, "resource_type", "video"));
        return (String) uploadResult.get("secure_url");
    }

    @Override
    public void deleteImage(String fileName) throws Exception {
        cloudinary.uploader().destroy(fileName, ObjectUtils.emptyMap());
    }

    @Override
    public void deletePdf(String fileName) throws Exception {
        cloudinary.uploader().destroy(fileName + ".pdf", ObjectUtils.asMap("resource_type", "raw"));
    }

    @Override
    public void deleteVideo(String fileName) throws Exception {
        cloudinary.uploader().destroy(fileName, ObjectUtils.asMap("resource_type", "video"));
    }
}
