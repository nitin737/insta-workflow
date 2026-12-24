package com.instaworkflow.authservice.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "auth")
public record AuthProperties(
        String issuer,
        JwtProperties jwt,
        BootstrapProperties bootstrap,
        IntrospectionProperties introspection
) {
    public AuthProperties {
        if (issuer == null || issuer.isBlank()) {
            issuer = "http://localhost:8083";
        }
        if (jwt == null) {
            jwt = new JwtProperties("instaworkflow-auth-key-1", "", "", 3600L);
        }
        if (bootstrap == null) {
            bootstrap = new BootstrapProperties("admin", "");
        }
        if (introspection == null) {
            introspection = new IntrospectionProperties("");
        }
    }

    public record JwtProperties(
            String keyId,
            String privateKeyPem,
            String publicKeyPem,
            long tokenTtlSeconds
    ) {
        public JwtProperties {
            if (keyId == null || keyId.isBlank()) {
                keyId = "instaworkflow-auth-key-1";
            }
            if (tokenTtlSeconds <= 0) {
                tokenTtlSeconds = 3600L;
            }
        }
    }

    public record BootstrapProperties(
            String adminName,
            String adminApiKey
    ) {}

    public record IntrospectionProperties(
            String internalKey
    ) {}
}
