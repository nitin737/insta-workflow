package com.instaworkflow.authservice.controller;

import com.instaworkflow.authservice.config.AuthProperties;
import com.instaworkflow.authservice.model.Tenant;
import com.instaworkflow.authservice.service.CryptoUtils;
import com.instaworkflow.authservice.service.TokenService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/v1/auth")
@Tag(name = "Authentication API", description = "Token exchange and introspection endpoints")
public class AuthController {

    private static final String API_KEY_HEADER = "X-API-KEY";
    private static final String INTERNAL_KEY_HEADER = "X-INTERNAL-SERVICE-KEY";

    private final TokenService tokenService;
    private final AuthProperties authProperties;

    public AuthController(TokenService tokenService, AuthProperties authProperties) {
        this.tokenService = tokenService;
        this.authProperties = authProperties;
    }

    @PostMapping("/token")
    @Operation(summary = "Exchange API key for JWT", description = "Validates X-API-KEY header or request body apiKey and returns a short-lived RS256 JWT")
    public ResponseEntity<?> issueToken(
            @RequestHeader(value = API_KEY_HEADER, required = false) String headerApiKey,
            @RequestBody(required = false) TokenRequest body) {
        String apiKey = (headerApiKey != null && !headerApiKey.isBlank())
                ? headerApiKey
                : (body != null ? body.apiKey() : null);

        if (apiKey == null || apiKey.isBlank()) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("error", "missing_api_key", "message", "Provide X-API-KEY header or apiKey in request body"));
        }

        Optional<Tenant> tenantOpt = tokenService.authenticateByApiKey(apiKey);
        if (tenantOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "invalid_api_key", "message", "Invalid, expired, or revoked API key"));
        }

        return ResponseEntity.ok(tokenService.issueToken(tenantOpt.get()));
    }

    @PostMapping("/introspect")
    @Operation(summary = "Introspect JWT or API key", description = "Validates a JWT token or legacy X-API-KEY and returns active status and claims")
    public ResponseEntity<?> introspect(
            @RequestHeader(value = API_KEY_HEADER, required = false) String headerApiKey,
            @RequestHeader(value = INTERNAL_KEY_HEADER, required = false) String internalKey,
            @RequestBody(required = false) IntrospectRequest body) {
        String expectedInternalKey = authProperties.introspection().internalKey();
        if (expectedInternalKey == null || expectedInternalKey.isBlank()
                || !CryptoUtils.constantTimeEquals(expectedInternalKey, internalKey)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "unauthorized", "message", "Invalid or unconfigured internal service key"));
        }

        if (body != null && body.token() != null && !body.token().isBlank()) {
            return ResponseEntity.ok(tokenService.introspectJwt(body.token()));
        }

        String apiKey = (headerApiKey != null && !headerApiKey.isBlank())
                ? headerApiKey
                : (body != null ? body.apiKey() : null);

        if (apiKey != null && !apiKey.isBlank()) {
            return ResponseEntity.ok(tokenService.introspectApiKey(apiKey));
        }

        return ResponseEntity.ok(TokenService.IntrospectionResult.inactive());
    }

    public record TokenRequest(String apiKey) {}
    public record IntrospectRequest(String token, String apiKey) {}
}
