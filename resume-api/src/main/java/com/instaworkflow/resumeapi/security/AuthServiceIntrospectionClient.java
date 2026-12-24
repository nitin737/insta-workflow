package com.instaworkflow.resumeapi.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Calls auth-service's introspection endpoint for transitional X-API-KEY support
 * with short-TTL in-memory caching keyed by SHA-256 hash of the API key.
 */
@Component
public class AuthServiceIntrospectionClient {

    private static final int MAX_CACHE_ENTRIES = 1000;

    private final RestClient restClient;
    private final String internalKey;
    private final long cacheTtlSeconds;
    private final Map<String, CacheEntry> cache = new ConcurrentHashMap<>();

    public AuthServiceIntrospectionClient(
            @Value("${auth.service-url:http://localhost:8083}") String authServiceUrl,
            @Value("${auth.internal-key:}") String internalKey,
            @Value("${auth.legacy-api-key.cache-ttl-seconds:30}") long cacheTtlSeconds) {
        org.springframework.http.client.SimpleClientHttpRequestFactory requestFactory =
                new org.springframework.http.client.SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(java.time.Duration.ofSeconds(3));
        requestFactory.setReadTimeout(java.time.Duration.ofSeconds(5));
        this.restClient = RestClient.builder()
                .baseUrl(authServiceUrl)
                .requestFactory(requestFactory)
                .build();
        this.internalKey = internalKey;
        this.cacheTtlSeconds = Math.max(cacheTtlSeconds, 0L);
    }

    public Optional<AuthenticatedTenant> introspectApiKey(String rawApiKey) {
        if (rawApiKey == null || rawApiKey.isBlank()) {
            return Optional.empty();
        }
        String trimmed = rawApiKey.trim();
        String cacheKey = sha256Hex(trimmed);
        Instant now = Instant.now();

        if (cacheTtlSeconds > 0) {
            CacheEntry cached = cache.get(cacheKey);
            if (cached != null) {
                if (cached.expiresAt().isAfter(now)) {
                    return cached.tenant();
                }
                cache.remove(cacheKey, cached);
            }
        }

        RestClient.RequestBodySpec request = restClient.post()
                .uri("/api/v1/auth/introspect")
                .contentType(MediaType.APPLICATION_JSON);

        if (internalKey != null && !internalKey.isBlank()) {
            request.header("X-INTERNAL-SERVICE-KEY", internalKey);
        }

        IntrospectionResponse response = request
                .body(Map.of("apiKey", trimmed))
                .retrieve()
                .body(IntrospectionResponse.class);

        Optional<AuthenticatedTenant> result = Optional.empty();
        if (response != null && response.active() && response.sub() != null) {
            try {
                result = Optional.of(new AuthenticatedTenant(
                        Long.parseLong(response.sub().trim()),
                        response.tenant_name(),
                        response.tier(),
                        response.roles() != null ? new LinkedHashSet<>(response.roles()) : Set.of("ROLE_TENANT"),
                        response.scopes() != null ? new LinkedHashSet<>(response.scopes()) : Set.of()
                ));
            } catch (NumberFormatException ignored) {
                return Optional.empty();
            }
        }

        if (cacheTtlSeconds > 0 && result.isPresent()) {
            if (cache.size() >= MAX_CACHE_ENTRIES) {
                cache.entrySet().removeIf(e -> !e.getValue().expiresAt().isAfter(now));
            }
            if (cache.size() < MAX_CACHE_ENTRIES) {
                cache.put(cacheKey, new CacheEntry(result, now.plusSeconds(cacheTtlSeconds)));
            }
        }

        return result;
    }

    private String sha256Hex(String input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] encoded = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(encoded.length * 2);
            for (byte b : encoded) {
                String h = Integer.toHexString(0xff & b);
                if (h.length() == 1) {
                    hex.append('0');
                }
                hex.append(h);
            }
            return hex.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 not available", e);
        }
    }

    private record CacheEntry(Optional<AuthenticatedTenant> tenant, Instant expiresAt) {}

    public record IntrospectionResponse(
            boolean active,
            String sub,
            String tenant_name,
            String tier,
            List<String> roles,
            List<String> scopes
    ) {}
}
