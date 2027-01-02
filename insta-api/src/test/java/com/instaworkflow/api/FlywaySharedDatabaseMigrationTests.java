package com.instaworkflow.api;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;
import java.util.Properties;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class FlywaySharedDatabaseMigrationTests {

    @Test
    void migrateSucceedsWhenSharedDatabaseAlreadyHasForeignServiceTables() throws Exception {
        Properties mainProps = loadProperties(Path.of("src/main/resources/application.properties"));
        Properties testProps = loadProperties(Path.of("src/test/resources/application.properties"));

        assertThat(mainProps.getProperty("spring.flyway.baseline-version"))
                .isEqualTo(testProps.getProperty("spring.flyway.baseline-version"));

        String jdbcUrl = "jdbc:h2:mem:flyway_shared_" + UUID.randomUUID() + ";MODE=PostgreSQL;DB_CLOSE_DELAY=-1";
        try (Connection conn = DriverManager.getConnection(jdbcUrl, "sa", "");
             Statement stmt = conn.createStatement()) {
            // Simulate auth-service or resume-api creating tables in the shared public schema before insta-api boots.
            stmt.execute("CREATE TABLE tenants (id BIGINT PRIMARY KEY, name VARCHAR(255))");
        }

        Flyway flyway = Flyway.configure()
                .dataSource(jdbcUrl, "sa", "")
                .locations("classpath:db/migration")
                .baselineOnMigrate(Boolean.parseBoolean(mainProps.getProperty("spring.flyway.baseline-on-migrate")))
                .baselineVersion(mainProps.getProperty("spring.flyway.baseline-version"))
                .load();

        var result = flyway.migrate();
        assertThat(result.migrationsExecuted).isGreaterThanOrEqualTo(5);

        try (Connection conn = DriverManager.getConnection(jdbcUrl, "sa", "");
             var rs = conn.getMetaData().getTables(null, null, "BRAND_KITS", null)) {
            assertThat(rs.next()).isTrue();
        }
    }

    @Test
    void migrateSucceedsWhenPreE02TablesAlreadyExist() throws Exception {
        Properties mainProps = loadProperties(Path.of("src/main/resources/application.properties"));
        String jdbcUrl = "jdbc:h2:mem:flyway_pree02_" + UUID.randomUUID() + ";MODE=PostgreSQL;DB_CLOSE_DELAY=-1";

        try (Connection conn = DriverManager.getConnection(jdbcUrl, "sa", "");
             Statement stmt = conn.createStatement()) {
            stmt.execute("""
                    CREATE TABLE jobs (
                        id UUID PRIMARY KEY,
                        tenant_id BIGINT,
                        topic VARCHAR(255),
                        pillar VARCHAR(255),
                        tone VARCHAR(255),
                        scheduled_at TIMESTAMP,
                        created_at TIMESTAMP,
                        updated_at TIMESTAMP
                    )
                    """);
            stmt.execute("""
                    CREATE TABLE brand_kits (
                        id VARCHAR(128) PRIMARY KEY,
                        tenant_id BIGINT NOT NULL,
                        version INTEGER NOT NULL,
                        name VARCHAR(255) NOT NULL,
                        handle VARCHAR(128) NOT NULL,
                        initials VARCHAR(8) NOT NULL,
                        logo_data_url TEXT,
                        accent VARCHAR(16) NOT NULL,
                        secondary_accent VARCHAR(16) NOT NULL,
                        bg_hex VARCHAR(16) NOT NULL,
                        surface_hex VARCHAR(16) NOT NULL,
                        bg_style VARCHAR(32) NOT NULL,
                        font_pair VARCHAR(32) NOT NULL,
                        cta_footer TEXT NOT NULL,
                        is_default BOOLEAN NOT NULL,
                        created_at TIMESTAMP WITH TIME ZONE NOT NULL,
                        updated_at TIMESTAMP WITH TIME ZONE NOT NULL
                    )
                    """);
            stmt.execute("""
                    CREATE TABLE post_insights (
                        id UUID PRIMARY KEY,
                        job_id UUID,
                        instagram_media_id VARCHAR(255),
                        pillar VARCHAR(255),
                        tone VARCHAR(255),
                        impressions INTEGER NOT NULL,
                        reach INTEGER NOT NULL,
                        saved INTEGER NOT NULL,
                        shares INTEGER NOT NULL,
                        likes INTEGER NOT NULL,
                        comments INTEGER NOT NULL,
                        engagement_score DOUBLE PRECISION NOT NULL,
                        captured_at TIMESTAMP
                    )
                    """);
            UUID jobId = UUID.randomUUID();
            UUID insightId = UUID.randomUUID();
            stmt.execute("INSERT INTO jobs (id, tenant_id, topic, pillar, tone) VALUES ('"
                    + jobId + "', 1, 'spf13/cobra', 'Go Bites', 'educational')");
            stmt.execute("INSERT INTO post_insights (id, job_id, pillar, tone, impressions, reach, saved, shares, likes, comments, engagement_score) VALUES ('"
                    + insightId + "', '" + jobId + "', '   ', NULL, 100, 50, 1, 0, 2, 0, 10.0)");
        }

        Flyway flyway = Flyway.configure()
                .dataSource(jdbcUrl, "sa", "")
                .locations("classpath:db/migration")
                .baselineOnMigrate(Boolean.parseBoolean(mainProps.getProperty("spring.flyway.baseline-on-migrate")))
                .baselineVersion(mainProps.getProperty("spring.flyway.baseline-version"))
                .load();

        var result = flyway.migrate();
        assertThat(result.migrationsExecuted).isGreaterThanOrEqualTo(4);

        try (Connection conn = DriverManager.getConnection(jdbcUrl, "sa", "");
             Statement stmt = conn.createStatement();
             var rs = stmt.executeQuery("SELECT pillar, tone FROM post_insights")) {
            assertThat(rs.next()).isTrue();
            assertThat(rs.getString("pillar")).isEqualTo("Go Bites");
            assertThat(rs.getString("tone")).isEqualTo("educational");
        }
    }

    private static Properties loadProperties(Path path) throws Exception {
        Properties props = new Properties();
        try (InputStream in = Files.newInputStream(path)) {
            props.load(in);
        }
        return props;
    }
}
