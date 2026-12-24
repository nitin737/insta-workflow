package com.instaworkflow.api.security;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;

import java.util.*;

/**
 * Lightweight identity principal extracted from auth-service JWT claims.
 */
public record AuthenticatedTenant(
        Long tenantId,
        String name,
        String tier,
        Set<String> roles,
        Set<String> scopes
) {
    public AuthenticatedTenant {
        if (tier == null || tier.isBlank()) {
            tier = "free";
        } else {
            tier = tier.trim().toLowerCase(Locale.ROOT);
        }
        roles = roles != null ? Set.copyOf(roles) : Set.of();
        scopes = scopes != null ? Set.copyOf(scopes) : Set.of();
    }

    public static AuthenticatedTenant fromAuthentication(Authentication authentication) {
        if (authentication == null) {
            throw new IllegalStateException("No authentication present in security context");
        }
        Object principal = authentication.getPrincipal();
        if (principal instanceof AuthenticatedTenant tenant) {
            return tenant;
        }
        if (principal instanceof Jwt jwt) {
            return fromJwt(jwt);
        }
        throw new IllegalStateException("Unsupported authentication principal type: " +
                (principal != null ? principal.getClass().getName() : "null"));
    }

    public static AuthenticatedTenant fromJwt(Jwt jwt) {
        Long tenantId = parseTenantId(jwt.getSubject());
        String name = jwt.getClaimAsString("tenant_name");
        String tier = jwt.getClaimAsString("tier");

        Set<String> roles = new LinkedHashSet<>();
        List<String> roleClaims = jwt.getClaimAsStringList("roles");
        if (roleClaims != null) {
            roles.addAll(roleClaims);
        }

        Set<String> scopes = new LinkedHashSet<>();
        List<String> scopeClaims = jwt.getClaimAsStringList("scopes");
        if (scopeClaims != null) {
            scopes.addAll(scopeClaims);
        }
        String scopeStr = jwt.getClaimAsString("scope");
        if (scopeStr != null && !scopeStr.isBlank()) {
            for (String s : scopeStr.split("\\s+")) {
                if (!s.isBlank()) {
                    scopes.add(s);
                }
            }
        }

        return new AuthenticatedTenant(tenantId, name, tier, roles, scopes);
    }

    public boolean isAdmin() {
        return roles.contains("ROLE_ADMIN") || roles.contains("ADMIN") || scopes.contains("admin");
    }

    public Collection<GrantedAuthority> toAuthorities() {
        List<GrantedAuthority> authorities = new ArrayList<>();
        for (String role : roles) {
            if (role != null && !role.isBlank()) {
                String normalized = role.startsWith("ROLE_") ? role : "ROLE_" + role;
                authorities.add(new SimpleGrantedAuthority(normalized));
            }
        }
        for (String scope : scopes) {
            if (scope != null && !scope.isBlank()) {
                authorities.add(new SimpleGrantedAuthority("SCOPE_" + scope));
            }
        }
        return authorities;
    }

    private static Long parseTenantId(String subject) {
        if (subject == null || subject.isBlank()) {
            throw new IllegalArgumentException("JWT subject (tenant_id) is missing");
        }
        try {
            return Long.parseLong(subject.trim());
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("JWT subject must be a numeric tenant ID, got: " + subject, e);
        }
    }
}
