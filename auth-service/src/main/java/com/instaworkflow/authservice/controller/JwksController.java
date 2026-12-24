package com.instaworkflow.authservice.controller;

import com.instaworkflow.authservice.config.AuthProperties;
import com.instaworkflow.authservice.service.JwtKeyService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
public class JwksController {

    private final JwtKeyService jwtKeyService;
    private final AuthProperties authProperties;

    public JwksController(JwtKeyService jwtKeyService, AuthProperties authProperties) {
        this.jwtKeyService = jwtKeyService;
        this.authProperties = authProperties;
    }

    @GetMapping("/.well-known/jwks.json")
    public Map<String, Object> jwks() {
        return jwtKeyService.getPublicJwkSetJson();
    }

    @GetMapping("/.well-known/openid-configuration")
    public Map<String, Object> openIdConfiguration() {
        String issuer = authProperties.issuer();
        return Map.of(
                "issuer", issuer,
                "jwks_uri", issuer + "/.well-known/jwks.json",
                "token_endpoint", issuer + "/api/v1/auth/token",
                "introspection_endpoint", issuer + "/api/v1/auth/introspect",
                "id_token_signing_alg_values_supported", List.of("RS256"),
                "response_types_supported", List.of("token")
        );
    }
}
