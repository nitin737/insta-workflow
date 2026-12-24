package com.instaworkflow.resumeapi.security;

import com.instaworkflow.resumeapi.config.SecurityConfig;
import com.instaworkflow.resumeapi.controller.ResumeController;
import com.instaworkflow.resumeapi.controller.TenantController;
import com.instaworkflow.resumeapi.service.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Page;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.aot.DisabledInAotMode;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(controllers = {ResumeController.class, TenantController.class})
@Import(SecurityConfig.class)
@DisabledInAotMode
class ResumeSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private JwtDecoder jwtDecoder;

    @MockBean
    private AuthServiceIntrospectionClient introspectionClient;

    @MockBean
    private ResumeService resumeService;

    @MockBean
    private AsyncGenerationService asyncGenerationService;

    @MockBean
    private ResumeExportService resumeExportService;

    @MockBean
    private ResumeAnalysisService resumeAnalysisService;

    @MockBean
    private TenantService tenantService;

    @Test
    void schemaEndpointIsPublic() throws Exception {
        mockMvc.perform(get("/api/v1/resumes/schema"))
                .andExpect(status().isOk());
    }

    @Test
    void unauthenticatedRequestToProtectedEndpointReturns401() throws Exception {
        mockMvc.perform(get("/api/v1/resumes"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void readScopeAllowsListResumesButDeniesWriteEndpoint() throws Exception {
        when(resumeService.listResumes(eq(42L), any())).thenReturn(Page.empty());

        mockMvc.perform(get("/api/v1/resumes")
                        .with(jwt()
                                .jwt(j -> j.subject("42")
                                        .claim("tenant_name", "Reader Org")
                                        .claim("tier", "free")
                                        .claim("roles", List.of("ROLE_TENANT"))
                                        .claim("scopes", List.of("resume:read")))
                                .authorities(new SimpleGrantedAuthority("ROLE_TENANT"),
                                        new SimpleGrantedAuthority("SCOPE_resume:read"))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/resumes/data")
                        .contentType("application/json")
                        .content("{}")
                        .with(jwt()
                                .jwt(j -> j.subject("42")
                                        .claim("tenant_name", "Reader Org")
                                        .claim("tier", "free")
                                        .claim("roles", List.of("ROLE_TENANT"))
                                        .claim("scopes", List.of("resume:read")))
                                .authorities(new SimpleGrantedAuthority("ROLE_TENANT"),
                                        new SimpleGrantedAuthority("SCOPE_resume:read"))))
                .andExpect(status().isForbidden());
    }

    @Test
    void legacyApiKeyDelegatesToAuthServiceIntrospection() throws Exception {
        AuthenticatedTenant tenant = new AuthenticatedTenant(
                7L, "Legacy Org", "pro", Set.of("ROLE_TENANT"), Set.of("resume:read", "resume:write")
        );
        when(introspectionClient.introspectApiKey("legacy-key-1")).thenReturn(Optional.of(tenant));
        when(resumeService.listResumes(eq(7L), any())).thenReturn(Page.empty());

        mockMvc.perform(get("/api/v1/resumes").header("X-API-KEY", "legacy-key-1"))
                .andExpect(status().isOk());

        when(introspectionClient.introspectApiKey("bad-key")).thenReturn(Optional.empty());
        mockMvc.perform(get("/api/v1/resumes").header("X-API-KEY", "bad-key"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void rotateApiKeyReturns410GonePointingToAuthService() throws Exception {
        mockMvc.perform(post("/api/v1/tenant/api-key/rotate")
                        .with(jwt()
                                .jwt(j -> j.subject("42").claim("tier", "free"))
                                .authorities(new SimpleGrantedAuthority("SCOPE_resume:write"))))
                .andExpect(status().isGone())
                .andExpect(jsonPath("$.movedTo").exists());
    }

    @Test
    void tenantUsageUsesJwtSubjectAndReturns200() throws Exception {
        when(tenantService.getUsageStats(42L)).thenReturn(Map.of("savedResumes", 3L, "totalJobs", 5L));

        mockMvc.perform(get("/api/v1/tenant/usage")
                        .with(jwt()
                                .jwt(j -> j.subject("42")
                                        .claim("tenant_name", "Org")
                                        .claim("tier", "pro"))
                                .authorities(new SimpleGrantedAuthority("SCOPE_resume:read"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.savedResumes").value(3));
    }
}
