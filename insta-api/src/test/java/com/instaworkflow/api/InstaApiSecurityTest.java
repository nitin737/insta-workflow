package com.instaworkflow.api;

import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.repository.JobRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestSecurityConfig.class)
class InstaApiSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JobRepository jobRepository;

    @Test
    void unauthenticatedRequestsAreRejected() throws Exception {
        mockMvc.perform(get("/api/v1/carousels"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/carousels")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"topic\":\"spf13/cobra\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void readOnlyScopeCanListOwnJobsButCannotGenerate() throws Exception {
        Job t1 = new Job("tenant-1-topic", JobStatus.COMPLETED);
        t1.setTenantId(101L);
        jobRepository.save(t1);

        Job t2 = new Job("tenant-2-topic", JobStatus.COMPLETED);
        t2.setTenantId(202L);
        jobRepository.save(t2);

        mockMvc.perform(get("/api/v1/carousels")
                        .with(jwt()
                                .jwt(j -> j.subject("101")
                                        .claim("tenant_name", "Tenant 1")
                                        .claim("tier", "free")
                                        .claim("roles", List.of("ROLE_TENANT"))
                                        .claim("scopes", List.of("carousel:read")))
                                .authorities(new SimpleGrantedAuthority("ROLE_TENANT"),
                                        new SimpleGrantedAuthority("SCOPE_carousel:read"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].topic").value("tenant-1-topic"))
                .andExpect(jsonPath("$[0].tenantId").value(101))
                .andExpect(jsonPath("$.length()").value(1));

        mockMvc.perform(post("/api/v1/carousels")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"topic\":\"spf13/cobra\"}")
                        .with(jwt()
                                .jwt(j -> j.subject("101")
                                        .claim("roles", List.of("ROLE_TENANT"))
                                        .claim("scopes", List.of("carousel:read")))
                                .authorities(new SimpleGrantedAuthority("ROLE_TENANT"),
                                        new SimpleGrantedAuthority("SCOPE_carousel:read"))))
                .andExpect(status().isForbidden());
    }
}
