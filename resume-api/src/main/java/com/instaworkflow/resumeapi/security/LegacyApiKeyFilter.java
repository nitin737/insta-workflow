package com.instaworkflow.resumeapi.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Optional;

/**
 * Transitional filter that delegates X-API-KEY headers to auth-service introspection
 * when no Bearer JWT is provided. Does not query any local tenant database table.
 */
public class LegacyApiKeyFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(LegacyApiKeyFilter.class);
    private static final String API_KEY_HEADER = "X-API-KEY";
    private static final String AUTHORIZATION_HEADER = "Authorization";

    private final AuthServiceIntrospectionClient introspectionClient;

    public LegacyApiKeyFilter(AuthServiceIntrospectionClient introspectionClient) {
        this.introspectionClient = introspectionClient;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {

        String authHeader = request.getHeader(AUTHORIZATION_HEADER);
        String apiKey = request.getHeader(API_KEY_HEADER);

        boolean hasBearer = authHeader != null && authHeader.regionMatches(true, 0, "Bearer ", 0, 7);
        boolean alreadyAuthenticated = SecurityContextHolder.getContext().getAuthentication() != null;

        if (!hasBearer && !alreadyAuthenticated && apiKey != null && !apiKey.isBlank()) {
            try {
                Optional<AuthenticatedTenant> tenantOpt = introspectionClient.introspectApiKey(apiKey);
                if (tenantOpt.isPresent()) {
                    AuthenticatedTenant tenant = tenantOpt.get();
                    UsernamePasswordAuthenticationToken authentication =
                            new UsernamePasswordAuthenticationToken(tenant, null, tenant.toAuthorities());
                    SecurityContextHolder.getContext().setAuthentication(authentication);
                } else {
                    response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                    response.setContentType("application/json");
                    response.getWriter().write("{\"status\":401,\"error\":\"Unauthorized\",\"message\":\"Invalid API Key\"}");
                    return;
                }
            } catch (Exception ex) {
                log.error("Failed to introspect legacy API key via auth-service: {}", ex.getMessage());
                response.setStatus(HttpServletResponse.SC_SERVICE_UNAVAILABLE);
                response.setContentType("application/json");
                response.getWriter().write("{\"status\":503,\"error\":\"Service Unavailable\",\"message\":\"Authentication service unavailable\"}");
                return;
            }
        }

        filterChain.doFilter(request, response);
    }
}
