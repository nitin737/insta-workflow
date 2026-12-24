package com.instaworkflow.authservice;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.authservice.model.ApiKey;
import com.instaworkflow.authservice.model.Tenant;
import com.instaworkflow.authservice.repository.ApiKeyRepository;
import com.instaworkflow.authservice.repository.TenantRepository;
import com.instaworkflow.authservice.service.CryptoUtils;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Instant;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class AuthServiceIntegrationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private TenantRepository tenantRepository;

    @Autowired
    private ApiKeyRepository apiKeyRepository;

    private String exchangeApiKeyForToken(String apiKey) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/v1/auth/token")
                        .header("X-API-KEY", apiKey))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tokenType").value("Bearer"))
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andReturn();
        JsonNode json = objectMapper.readTree(result.getResponse().getContentAsString());
        return json.get("accessToken").asText();
    }

    @Test
    void jwksAndOpenIdConfigArePubliclyAccessible() throws Exception {
        mockMvc.perform(get("/.well-known/jwks.json"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.keys[0].kty").value("RSA"))
                .andExpect(jsonPath("$.keys[0].kid").value("test-key-1"))
                .andExpect(jsonPath("$.keys[0].n").isNotEmpty())
                .andExpect(jsonPath("$.keys[0].e").isNotEmpty());

        mockMvc.perform(get("/.well-known/openid-configuration"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.issuer").value("http://auth-test.local"))
                .andExpect(jsonPath("$.jwks_uri").value("http://auth-test.local/.well-known/jwks.json"));
    }

    @Test
    void rejectsInvalidAndMissingApiKeys() throws Exception {
        mockMvc.perform(post("/api/v1/auth/token"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/v1/auth/token")
                        .header("X-API-KEY", "invalid-key-xyz"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void fullAdminProvisioningTokenExchangeRotationAndRbacFlow() throws Exception {
        // 1. Exchange bootstrap admin key for JWT
        String adminToken = exchangeApiKeyForToken("test-admin-raw-key-123");

        // 2. Provision a standard tenant as admin
        String createBody = """
                {
                  "name": "acme-org",
                  "tier": "pro",
                  "roles": ["ROLE_TENANT"],
                  "scopes": ["resume:read", "resume:write", "carousel:generate"],
                  "label": "initial"
                }
                """;
        MvcResult createResult = mockMvc.perform(post("/api/v1/admin/tenants")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createBody))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("acme-org"))
                .andExpect(jsonPath("$.tier").value("pro"))
                .andExpect(jsonPath("$.apiKey").isNotEmpty())
                .andReturn();

        JsonNode created = objectMapper.readTree(createResult.getResponse().getContentAsString());
        String tenantApiKey = created.get("apiKey").asText();

        // 3. Exchange tenant API key for JWT and verify claims via introspect
        String tenantToken = exchangeApiKeyForToken(tenantApiKey);

        mockMvc.perform(post("/api/v1/auth/introspect")
                        .header("X-INTERNAL-SERVICE-KEY", "test-internal-key-secret")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"" + tenantToken + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(true))
                .andExpect(jsonPath("$.tenant_name").value("acme-org"))
                .andExpect(jsonPath("$.tier").value("pro"));

        // 4. Tenant can access /api/v1/tenants/me but NOT /api/v1/admin/tenants
        mockMvc.perform(get("/api/v1/tenants/me")
                        .header("Authorization", "Bearer " + tenantToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("acme-org"))
                .andExpect(jsonPath("$.apiKeys[0].revoked").value(false));

        mockMvc.perform(get("/api/v1/admin/tenants")
                        .header("Authorization", "Bearer " + tenantToken))
                .andExpect(status().isForbidden());

        // 5. Rotate API key -> old key rejected, new key accepted
        MvcResult rotateResult = mockMvc.perform(post("/api/v1/tenants/api-key/rotate")
                        .header("Authorization", "Bearer " + tenantToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.apiKey").isNotEmpty())
                .andReturn();

        String rotatedKey = objectMapper.readTree(rotateResult.getResponse().getContentAsString())
                .get("apiKey").asText();
        assertThat(rotatedKey).isNotEqualTo(tenantApiKey);

        mockMvc.perform(post("/api/v1/auth/token")
                        .header("X-API-KEY", tenantApiKey))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/auth/token")
                        .header("X-API-KEY", rotatedKey))
                .andExpect(status().isOk());

        // 6. Introspect legacy API key works for new key and inactive for old key
        mockMvc.perform(post("/api/v1/auth/introspect")
                        .header("X-INTERNAL-SERVICE-KEY", "test-internal-key-secret")
                        .header("X-API-KEY", rotatedKey))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(true))
                .andExpect(jsonPath("$.tenant_name").value("acme-org"));

        mockMvc.perform(post("/api/v1/auth/introspect")
                        .header("X-INTERNAL-SERVICE-KEY", "test-internal-key-secret")
                        .header("X-API-KEY", tenantApiKey))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));

        // 7. Introspect rejects missing or invalid internal service key
        mockMvc.perform(post("/api/v1/auth/introspect")
                        .header("X-API-KEY", rotatedKey))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/auth/introspect")
                        .header("X-INTERNAL-SERVICE-KEY", "wrong-key")
                        .header("X-API-KEY", rotatedKey))
                .andExpect(status().isUnauthorized());

        // 8. Duplicate name with surrounding whitespace returns 400
        mockMvc.perform(post("/api/v1/admin/tenants")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\" acme-org \"}"))
                .andExpect(status().isBadRequest());

        // 9. Deactivated tenant cannot access /me or rotate keys with unexpired JWT
        long tenantId = created.get("id").asLong();
        mockMvc.perform(patch("/api/v1/admin/tenants/" + tenantId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":false}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/tenants/me")
                        .header("Authorization", "Bearer " + tenantToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/tenants/api-key/rotate")
                        .header("Authorization", "Bearer " + tenantToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void expiredApiKeyIsRejected() throws Exception {
        Tenant tenant = new Tenant();
        tenant.setName("expired-org");
        tenant.setTier("free");
        tenant.setRoles(Set.of("ROLE_TENANT"));
        tenant.setScopes(Set.of("resume:read"));
        tenant = tenantRepository.save(tenant);

        String rawKey = "iwk_expired_test_key";
        ApiKey key = new ApiKey();
        key.setTenant(tenant);
        key.setKeyHash(CryptoUtils.sha256Hex(rawKey));
        key.setKeyPrefix("iwk_expired");
        key.setLabel("expired");
        key.setExpiresAt(Instant.now().minusSeconds(60));
        apiKeyRepository.save(key);

        mockMvc.perform(post("/api/v1/auth/token")
                        .header("X-API-KEY", rawKey))
                .andExpect(status().isUnauthorized());
    }
}
