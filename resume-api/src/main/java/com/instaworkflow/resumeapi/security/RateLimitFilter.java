package com.instaworkflow.resumeapi.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.resumeapi.model.ErrorResponse;
import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import io.github.bucket4j.ConsumptionProbe;
import io.github.bucket4j.Refill;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

public class RateLimitFilter extends OncePerRequestFilter {

    private final Map<String, Bucket> tenantBuckets = new ConcurrentHashMap<>();
    private final ObjectMapper objectMapper;

    @Value("${resume.rate-limit.free:10}")
    private int freeLimit = 10;

    @Value("${resume.rate-limit.pro:60}")
    private int proLimit = 60;

    @Value("${resume.rate-limit.enterprise:300}")
    private int enterpriseLimit = 300;

    public RateLimitFilter(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public int resolveLimitForTier(String tier) {
        if (tier == null) {
            return freeLimit;
        }
        return switch (tier.trim().toLowerCase()) {
            case "pro" -> proLimit;
            case "enterprise" -> enterpriseLimit;
            default -> freeLimit;
        };
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {

        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        AuthenticatedTenant tenant = extractTenant(authentication);

        if (tenant != null) {
            String tier = tenant.tier();
            int limit = resolveLimitForTier(tier);
            String bucketKey = tenant.tenantId() + ":" + tier;
            Bucket bucket = tenantBuckets.computeIfAbsent(bucketKey, k -> createBucket(limit));

            ConsumptionProbe probe = bucket.tryConsumeAndReturnRemaining(1);
            response.setHeader("X-RateLimit-Limit", String.valueOf(limit));
            response.setHeader("X-RateLimit-Remaining", String.valueOf(probe.getRemainingTokens()));

            if (!probe.isConsumed()) {
                long retryAfterSeconds = Math.max(1L, Duration.ofNanos(probe.getNanosToWaitForRefill()).toSeconds());
                response.setHeader("Retry-After", String.valueOf(retryAfterSeconds));
                response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
                response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                ErrorResponse error = new ErrorResponse(
                        Instant.now().toString(),
                        HttpStatus.TOO_MANY_REQUESTS.value(),
                        HttpStatus.TOO_MANY_REQUESTS.getReasonPhrase(),
                        "Rate limit exceeded for tier '" + tier + "'. Try again in " + retryAfterSeconds + " seconds.",
                        request.getRequestURI()
                );
                response.getWriter().write(objectMapper.writeValueAsString(error));
                return;
            }
        }

        filterChain.doFilter(request, response);
    }

    private AuthenticatedTenant extractTenant(Authentication authentication) {
        if (authentication == null) {
            return null;
        }
        Object principal = authentication.getPrincipal();
        if (principal instanceof AuthenticatedTenant tenant) {
            return tenant;
        }
        if (principal instanceof Jwt jwt) {
            return AuthenticatedTenant.fromJwt(jwt);
        }
        return null;
    }

    private Bucket createBucket(int requestsPerMinute) {
        Bandwidth limit = Bandwidth.classic(requestsPerMinute, Refill.greedy(requestsPerMinute, Duration.ofMinutes(1)));
        return Bucket.builder().addLimit(limit).build();
    }
}
