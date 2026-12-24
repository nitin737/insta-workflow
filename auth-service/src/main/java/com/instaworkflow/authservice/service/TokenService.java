package com.instaworkflow.authservice.service;

import com.instaworkflow.authservice.config.AuthProperties;
import com.instaworkflow.authservice.model.ApiKey;
import com.instaworkflow.authservice.model.Tenant;
import com.instaworkflow.authservice.repository.ApiKeyRepository;
import com.instaworkflow.authservice.repository.TenantRepository;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

@Service
public class TokenService {

    private final AuthProperties authProperties;
    private final JwtKeyService jwtKeyService;
    private final ApiKeyRepository apiKeyRepository;
    private final TenantRepository tenantRepository;

    public TokenService(AuthProperties authProperties,
                        JwtKeyService jwtKeyService,
                        ApiKeyRepository apiKeyRepository,
                        TenantRepository tenantRepository) {
        this.authProperties = authProperties;
        this.jwtKeyService = jwtKeyService;
        this.apiKeyRepository = apiKeyRepository;
        this.tenantRepository = tenantRepository;
    }

    @Transactional
    public Optional<Tenant> authenticateByApiKey(String rawApiKey) {
        if (rawApiKey == null || rawApiKey.isBlank()) {
            return Optional.empty();
        }
        String hash = CryptoUtils.sha256Hex(rawApiKey.trim());
        Instant now = Instant.now();

        Optional<ApiKey> apiKeyOpt = apiKeyRepository.findByKeyHash(hash);
        if (apiKeyOpt.isPresent()) {
            ApiKey apiKey = apiKeyOpt.get();
            if (!apiKey.isUsableAt(now)) {
                return Optional.empty();
            }
            apiKey.setLastUsedAt(now);
            apiKeyRepository.save(apiKey);
            return Optional.of(apiKey.getTenant());
        }

        // Backward-compatible lookup for legacy tenants.api_key_hash rows prior to SQL backfill.
        return tenantRepository.findByApiKeyHash(hash)
                .filter(Tenant::isActive);
    }

    public IssuedToken issueToken(Tenant tenant) {
        Instant now = Instant.now();
        long ttl = authProperties.jwt().tokenTtlSeconds();
        Instant expiresAt = now.plusSeconds(ttl);

        List<String> roles = tenant.getRoles() != null ? new ArrayList<>(tenant.getRoles()) : List.of("ROLE_TENANT");
        List<String> scopes = tenant.getScopes() != null ? new ArrayList<>(tenant.getScopes()) : List.of();
        String scopeString = String.join(" ", scopes);

        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(authProperties.issuer())
                .subject(String.valueOf(tenant.getId()))
                .issuedAt(now)
                .expiresAt(expiresAt)
                .id(UUID.randomUUID().toString())
                .claim("tenant_name", tenant.getName())
                .claim("tier", tenant.getTier() != null ? tenant.getTier() : "free")
                .claim("roles", roles)
                .claim("scopes", scopes)
                .claim("scope", scopeString)
                .build();

        JwsHeader header = JwsHeader.with(SignatureAlgorithm.RS256)
                .keyId(jwtKeyService.getKeyId())
                .build();

        String accessToken = jwtKeyService.getJwtEncoder()
                .encode(JwtEncoderParameters.from(header, claims))
                .getTokenValue();

        return new IssuedToken(
                accessToken,
                "Bearer",
                ttl,
                scopeString,
                tenant.getId(),
                tenant.getName(),
                tenant.getTier(),
                roles,
                scopes,
                expiresAt
        );
    }

    @Transactional
    public IntrospectionResult introspectApiKey(String rawApiKey) {
        Optional<Tenant> tenantOpt = authenticateByApiKey(rawApiKey);
        if (tenantOpt.isEmpty()) {
            return IntrospectionResult.inactive();
        }
        Tenant tenant = tenantOpt.get();
        List<String> roles = tenant.getRoles() != null ? new ArrayList<>(tenant.getRoles()) : List.of("ROLE_TENANT");
        List<String> scopes = tenant.getScopes() != null ? new ArrayList<>(tenant.getScopes()) : List.of();
        return new IntrospectionResult(
                true,
                String.valueOf(tenant.getId()),
                tenant.getName(),
                tenant.getTier(),
                roles,
                scopes,
                null
        );
    }

    public IntrospectionResult introspectJwt(String token) {
        if (token == null || token.isBlank()) {
            return IntrospectionResult.inactive();
        }
        try {
            Jwt jwt = jwtKeyService.getJwtDecoder().decode(token.trim());
            List<String> roles = jwt.getClaimAsStringList("roles");
            List<String> scopes = jwt.getClaimAsStringList("scopes");
            Long exp = jwt.getExpiresAt() != null ? jwt.getExpiresAt().getEpochSecond() : null;
            return new IntrospectionResult(
                    true,
                    jwt.getSubject(),
                    jwt.getClaimAsString("tenant_name"),
                    jwt.getClaimAsString("tier"),
                    roles != null ? roles : List.of(),
                    scopes != null ? scopes : List.of(),
                    exp
            );
        } catch (JwtException e) {
            return IntrospectionResult.inactive();
        }
    }

    public record IssuedToken(
            String accessToken,
            String tokenType,
            long expiresIn,
            String scope,
            Long tenantId,
            String tenantName,
            String tier,
            List<String> roles,
            List<String> scopes,
            Instant expiresAt
    ) {}

    public record IntrospectionResult(
            boolean active,
            String sub,
            String tenant_name,
            String tier,
            List<String> roles,
            List<String> scopes,
            Long exp
    ) {
        public static IntrospectionResult inactive() {
            return new IntrospectionResult(false, null, null, null, List.of(), List.of(), null);
        }
    }
}
