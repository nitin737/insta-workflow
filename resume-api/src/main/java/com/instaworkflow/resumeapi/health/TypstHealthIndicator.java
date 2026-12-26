package com.instaworkflow.resumeapi.health;

import com.instaworkflow.resumeapi.compiler.TypstCompiler;
import org.springframework.boot.actuate.health.Health;
import org.springframework.boot.actuate.health.HealthIndicator;
import org.springframework.stereotype.Component;

@Component
public class TypstHealthIndicator implements HealthIndicator {

    private final TypstCompiler typstCompiler;

    public TypstHealthIndicator(TypstCompiler typstCompiler) {
        this.typstCompiler = typstCompiler;
    }

    @Override
    public Health health() {
        return typstCompiler.isAvailable()
                ? Health.up().withDetail("engine", "TYPST").build()
                : Health.down().withDetail("engine", "TYPST").withDetail("reason", "Typst binary unavailable").build();
    }
}
