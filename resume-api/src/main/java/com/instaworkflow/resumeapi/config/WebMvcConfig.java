package com.instaworkflow.resumeapi.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Web MVC configuration.
 * Rate limiting is handled exclusively by {@link com.instaworkflow.resumeapi.security.RateLimitFilter}
 * to avoid duplicate IP-based throttling.
 */
@Configuration
public class WebMvcConfig implements WebMvcConfigurer {
}
