package com.instaworkflow.resumeapi.health;

import com.instaworkflow.resumeapi.compiler.GotenbergPdfRenderer;
import org.springframework.boot.actuate.health.Health;
import org.springframework.boot.actuate.health.HealthIndicator;
import org.springframework.stereotype.Component;

@Component
public class GotenbergHealthIndicator implements HealthIndicator {

    private final GotenbergPdfRenderer gotenbergPdfRenderer;

    public GotenbergHealthIndicator(GotenbergPdfRenderer gotenbergPdfRenderer) {
        this.gotenbergPdfRenderer = gotenbergPdfRenderer;
    }

    @Override
    public Health health() {
        if (!gotenbergPdfRenderer.isEnabled()) {
            return Health.unknown().withDetail("enabled", false).withDetail("reason", "Gotenberg is disabled").build();
        }
        return gotenbergPdfRenderer.checkHealth()
                ? Health.up().withDetail("enabled", true).build()
                : Health.down().withDetail("enabled", true).withDetail("reason", "Gotenberg /health unreachable").build();
    }
}
