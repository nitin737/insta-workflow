package com.instaworkflow.resumeapi.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.instaworkflow.resumeapi.model.EngineType;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;

@Service
public class RenderCacheService {

    private final Map<String, byte[]> cache;
    private final ObjectMapper canonicalMapper;
    private final int maxEntries;

    public RenderCacheService(@Value("${resume.cache.max-entries:100}") int maxEntries) {
        this.maxEntries = Math.max(1, maxEntries);
        this.cache = Collections.synchronizedMap(new LinkedHashMap<>(16, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<String, byte[]> eldest) {
                return size() > RenderCacheService.this.maxEntries;
            }
        });
        this.canonicalMapper = new ObjectMapper().configure(SerializationFeature.ORDER_MAP_ENTRIES_BY_KEYS, true);
    }

    public String computeKey(String templateId, EngineType engine, Map<String, String> theme, JsonNode data) {
        try {
            Map<String, String> sortedTheme = theme == null ? Collections.emptyMap() : new TreeMap<>(theme);
            Object dataObj = data == null ? null : canonicalMapper.treeToValue(data, Object.class);
            String canonicalData = canonicalMapper.writeValueAsString(dataObj);
            String canonicalTheme = canonicalMapper.writeValueAsString(sortedTheme);
            String raw = templateId + "|" + (engine != null ? engine.name() : "") + "|" + canonicalTheme + "|" + canonicalData;

            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(raw.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(hash.length * 2);
            for (byte b : hash) {
                String h = Integer.toHexString(0xff & b);
                if (h.length() == 1) {
                    hex.append('0');
                }
                hex.append(h);
            }
            return hex.toString();
        } catch (NoSuchAlgorithmException | com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new IllegalStateException("Failed to compute render cache key", e);
        }
    }

    public Optional<byte[]> get(String key) {
        byte[] value = cache.get(key);
        return value == null ? Optional.empty() : Optional.of(value.clone());
    }

    public void put(String key, byte[] pdfBytes) {
        if (key != null && pdfBytes != null) {
            cache.put(key, pdfBytes.clone());
        }
    }

    public int size() {
        return cache.size();
    }

    public void clear() {
        cache.clear();
    }
}
