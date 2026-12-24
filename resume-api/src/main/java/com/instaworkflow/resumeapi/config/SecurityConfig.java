package com.instaworkflow.resumeapi.config;

import com.instaworkflow.resumeapi.repository.TenantRepository;
import com.instaworkflow.resumeapi.security.ApiKeyAuthenticationFilter;
import com.instaworkflow.resumeapi.security.RateLimitFilter;
import jakarta.servlet.DispatcherType;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    private final TenantRepository tenantRepository;
    private final long rateLimitCapacity;
    private final long rateLimitRefillMinutes;

    public SecurityConfig(
            TenantRepository tenantRepository,
            @Value("${resume.rate-limit.capacity:10}") long rateLimitCapacity,
            @Value("${resume.rate-limit.refill-minutes:1}") long rateLimitRefillMinutes) {
        this.tenantRepository = tenantRepository;
        this.rateLimitCapacity = rateLimitCapacity;
        this.rateLimitRefillMinutes = rateLimitRefillMinutes;
    }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        ApiKeyAuthenticationFilter apiKeyAuthenticationFilter = new ApiKeyAuthenticationFilter(tenantRepository);
        RateLimitFilter rateLimitFilter = new RateLimitFilter(rateLimitCapacity, rateLimitRefillMinutes);

        http
            .csrf(AbstractHttpConfigurer::disable)
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                .dispatcherTypeMatchers(DispatcherType.ASYNC, DispatcherType.ERROR).permitAll()
                .requestMatchers(HttpMethod.GET, "/api/v1/resumes/schema").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/v1/templates/**").permitAll()
                .requestMatchers("/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html").permitAll()
                .requestMatchers("/actuator/health").permitAll()
                .anyRequest().authenticated()
            )
            .addFilterBefore(apiKeyAuthenticationFilter, UsernamePasswordAuthenticationFilter.class)
            .addFilterAfter(rateLimitFilter, ApiKeyAuthenticationFilter.class);

        return http.build();
    }
}
