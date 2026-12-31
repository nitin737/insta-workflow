-- V6: Add optional Editorial Theme System preset to brand_kits.
-- Standard SQL compatible with PostgreSQL and H2 MODE=PostgreSQL.

ALTER TABLE brand_kits
    ADD COLUMN theme_preset VARCHAR(32) NOT NULL DEFAULT 'obsidian-bento';
