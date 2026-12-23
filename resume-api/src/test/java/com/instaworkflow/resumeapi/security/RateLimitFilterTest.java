package com.instaworkflow.resumeapi.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.resumeapi.model.Tenant;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class RateLimitFilterTest {

    @Test
    void enforcesTierLimitsAndEmitsHeaders() throws Exception {
        RateLimitFilter filter = new RateLimitFilter(new ObjectMapper());

        Tenant freeTenant = new Tenant();
        freeTenant.setId(1L);
        freeTenant.setName("Free Org");
        freeTenant.setTier("free");

        SecurityContextHolder.getContext().setAuthentication(
                new ApiKeyAuthenticationToken("key", freeTenant, List.of())
        );

        try {
            // Consume all 10 allowed requests for free tier
            for (int i = 0; i < 10; i++) {
                MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/v1/resumes");
                MockHttpServletResponse res = new MockHttpServletResponse();
                filter.doFilter(req, res, new MockFilterChain());
                assertEquals(200, res.getStatus());
                assertEquals("10", res.getHeader("X-RateLimit-Limit"));
            }

            // 11th request should be throttled with JSON ErrorResponse
            MockHttpServletRequest blockedReq = new MockHttpServletRequest("GET", "/api/v1/resumes");
            MockHttpServletResponse blockedRes = new MockHttpServletResponse();
            filter.doFilter(blockedReq, blockedRes, new MockFilterChain());
            assertEquals(429, blockedRes.getStatus());
            assertNotNull(blockedRes.getHeader("Retry-After"));
            assertTrue(blockedRes.getContentAsString().contains("Rate limit exceeded"));
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    @Test
    void resolvesExpectedLimitsPerTier() {
        RateLimitFilter filter = new RateLimitFilter(new ObjectMapper());
        assertEquals(10, filter.resolveLimitForTier("free"));
        assertEquals(60, filter.resolveLimitForTier("pro"));
        assertEquals(300, filter.resolveLimitForTier("enterprise"));
        assertEquals(10, filter.resolveLimitForTier(null));
    }
}
