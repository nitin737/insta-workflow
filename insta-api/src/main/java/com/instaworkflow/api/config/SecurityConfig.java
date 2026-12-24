package com.instaworkflow.api.config;

import com.instaworkflow.api.security.AuthenticatedTenant;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .cors(Customizer.withDefaults())
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers("/actuator/health", "/actuator/info").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/carousels/json")
                            .hasAnyAuthority("SCOPE_carousel:generate", "ROLE_ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/v1/carousels", "/api/v1/carousels/**")
                            .hasAnyAuthority("SCOPE_carousel:read", "SCOPE_carousel:generate", "ROLE_ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/v1/carousels/**")
                            .hasAnyAuthority("SCOPE_carousel:generate", "ROLE_ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/v1/analytics/**")
                            .hasAnyAuthority("SCOPE_analytics:read", "SCOPE_carousel:generate", "ROLE_ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/v1/analytics/**")
                            .hasAnyAuthority("SCOPE_analytics:write", "SCOPE_carousel:generate", "ROLE_ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/v1/discovery/**")
                            .hasAnyAuthority("SCOPE_discovery:write", "SCOPE_carousel:generate", "ROLE_ADMIN")
                        .anyRequest().authenticated()
                )
                .oauth2ResourceServer(oauth2 -> oauth2
                        .jwt(jwt -> jwt.jwtAuthenticationConverter(SecurityConfig::convertJwt))
                );

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOriginPatterns(List.of("*"));
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }

    public static AbstractAuthenticationToken convertJwt(Jwt jwt) {
        AuthenticatedTenant tenant = AuthenticatedTenant.fromJwt(jwt);
        return new UsernamePasswordAuthenticationToken(tenant, jwt, tenant.toAuthorities());
    }
}
