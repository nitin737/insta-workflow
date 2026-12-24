package com.instaworkflow.resumeapi.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.resumeapi.security.AuthServiceIntrospectionClient;
import com.instaworkflow.resumeapi.security.AuthenticatedTenant;
import com.instaworkflow.resumeapi.security.LegacyApiKeyFilter;
import com.instaworkflow.resumeapi.security.RateLimitFilter;
import jakarta.servlet.DispatcherType;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    public RateLimitFilter rateLimitFilter(ObjectMapper objectMapper) {
        return new RateLimitFilter(objectMapper);
    }

    @Bean
    public FilterRegistrationBean<RateLimitFilter> rateLimitFilterRegistration(RateLimitFilter rateLimitFilter) {
        FilterRegistrationBean<RateLimitFilter> registration = new FilterRegistrationBean<>(rateLimitFilter);
        registration.setEnabled(false);
        return registration;
    }

    @Bean
    public SecurityFilterChain filterChain(
            HttpSecurity http,
            RateLimitFilter rateLimitFilter,
            AuthServiceIntrospectionClient introspectionClient,
            @Value("${auth.legacy-api-key.enabled:true}") boolean legacyApiKeyEnabled) throws Exception {

        http
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .dispatcherTypeMatchers(DispatcherType.ASYNC, DispatcherType.ERROR).permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/resumes/schema").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/templates/**").permitAll()
                        .requestMatchers("/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html").permitAll()
                        .requestMatchers("/actuator/health").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/resumes/**", "/api/v1/jobs/**", "/api/v1/tenant/usage", "/api/v1/tenant/me")
                            .hasAnyAuthority("SCOPE_resume:read", "SCOPE_resume:write", "ROLE_ADMIN")
                        .requestMatchers(HttpMethod.POST,
                                "/api/v1/resumes/preview",
                                "/api/v1/resumes/export",
                                "/api/v1/resumes/analyze/**",
                                "/api/v1/resumes/*/analyze/**")
                            .hasAnyAuthority("SCOPE_resume:read", "SCOPE_resume:write", "ROLE_ADMIN")
                        .requestMatchers("/api/v1/resumes/**")
                            .hasAnyAuthority("SCOPE_resume:write", "ROLE_ADMIN")
                        .anyRequest().authenticated()
                )
                .oauth2ResourceServer(oauth2 -> oauth2
                        .jwt(jwt -> jwt.jwtAuthenticationConverter(SecurityConfig::convertJwt))
                );

        if (legacyApiKeyEnabled) {
            LegacyApiKeyFilter legacyApiKeyFilter = new LegacyApiKeyFilter(introspectionClient);
            http.addFilterAfter(legacyApiKeyFilter, BearerTokenAuthenticationFilter.class);
            http.addFilterAfter(rateLimitFilter, LegacyApiKeyFilter.class);
        } else {
            http.addFilterAfter(rateLimitFilter, BearerTokenAuthenticationFilter.class);
        }

        return http.build();
    }

    public static AbstractAuthenticationToken convertJwt(Jwt jwt) {
        AuthenticatedTenant tenant = AuthenticatedTenant.fromJwt(jwt);
        return new UsernamePasswordAuthenticationToken(tenant, jwt, tenant.toAuthorities());
    }
}
