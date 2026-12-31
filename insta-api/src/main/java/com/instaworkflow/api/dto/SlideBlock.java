package com.instaworkflow.api.dto;

import com.fasterxml.jackson.annotation.JsonPropertyDescription;
import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;

import java.util.List;

@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "type")
@JsonSubTypes({
        @JsonSubTypes.Type(value = SlideBlock.RepoHeroSlide.class, name = "REPO_HERO"),
        @JsonSubTypes.Type(value = SlideBlock.PainCureSlide.class, name = "PAIN_CURE"),
        @JsonSubTypes.Type(value = SlideBlock.CodeDiffSlide.class, name = "CODE_DIFF"),
        @JsonSubTypes.Type(value = SlideBlock.DeepDiveGridSlide.class, name = "DEEP_DIVE_GRID"),
        @JsonSubTypes.Type(value = SlideBlock.DiagramSlide.class, name = "DIAGRAM"),
        @JsonSubTypes.Type(value = SlideBlock.QuickstartCtaSlide.class, name = "QUICKSTART_CTA"),
        @JsonSubTypes.Type(value = SlideBlock.StepCodeSlide.class, name = "STEP_CODE"),
        @JsonSubTypes.Type(value = SlideBlock.VsTableSlide.class, name = "VS_TABLE"),
        @JsonSubTypes.Type(value = SlideBlock.HookStatSlide.class, name = "HOOK_STAT"),
        @JsonSubTypes.Type(value = SlideBlock.BentoGridSlide.class, name = "BENTO_GRID")
})
public sealed interface SlideBlock permits
        SlideBlock.RepoHeroSlide,
        SlideBlock.PainCureSlide,
        SlideBlock.CodeDiffSlide,
        SlideBlock.DeepDiveGridSlide,
        SlideBlock.DiagramSlide,
        SlideBlock.QuickstartCtaSlide,
        SlideBlock.StepCodeSlide,
        SlideBlock.VsTableSlide,
        SlideBlock.HookStatSlide,
        SlideBlock.BentoGridSlide {

    record RepoHeroSlide(
            String owner,
            String repo,
            String stars,
            String bigTitle,
            String highlightedText,
            String description,
            String about,
            List<String> tags,
            String license,
            String activity,
            int watchers,
            int forks,
            String latestRelease,
            int contributorsCount,
            double langGoPct,
            double langOtherPct,
            String backgroundImage) implements SlideBlock {
    }

    record PainCureSlide(
            String headline,
            String pain,
            String cure,
            List<String> features,
            String backgroundImage) implements SlideBlock {
    }

    record CodeDiffSlide(
            String headline,
            String beforeCode,
            String afterCode,
            String takeaway,
            String language,
            String backgroundImage) implements SlideBlock {
    }

    record DeepDiveGridSlide(
            String headline,
            List<SlidePoint> points,
            String backgroundImage) implements SlideBlock {
    }

    record DiagramSlide(
            String headline,
            List<DiagramNode> nodes,
            List<DiagramEdge> edges,
            String caption,
            @JsonPropertyDescription("Flow direction: 'LR' (left-to-right, default) or 'TB' (top-to-bottom)") String direction,
            String backgroundImage) implements SlideBlock {
        public DiagramSlide(
                String headline,
                List<DiagramNode> nodes,
                List<DiagramEdge> edges,
                String caption,
                String backgroundImage) {
            this(headline, nodes, edges, caption, "LR", backgroundImage);
        }

        public record DiagramNode(
                String id,
                String label,
                String sublabel,
                String kind,
                @JsonPropertyDescription("Optional subsystem icon role: db, cache, queue, api, or client") String role,
                @JsonPropertyDescription("Optional explicit lane index (0..3)") Integer layer) {
            public DiagramNode(String id, String label, String sublabel, String kind) {
                this(id, label, sublabel, kind, null, null);
            }
        }

        public record DiagramEdge(String from, String to, String label) {
        }
    }

    record QuickstartCtaSlide(
            String headline,
            String quickstart,
            String minimalSetup,
            String language,
            List<SlideResource> resources,
            List<SlideCta> ctas,
            String backgroundImage) implements SlideBlock {
    }

    record StepCodeSlide(
            @JsonPropertyDescription("Tutorial step number from 1 to 10") Integer stepNumber,
            @JsonPropertyDescription("Short headline for this tutorial step") String headline,
            @JsonPropertyDescription("Concise instruction text (<= 220 chars)") String instruction,
            @JsonPropertyDescription("Single code snippet without markdown fences (<= 14 lines)") String code,
            @JsonPropertyDescription("Programming language for syntax highlighting, e.g. go, typescript, python, bash") String language,
            @JsonPropertyDescription("Optional short tip or gotcha note") String note,
            String backgroundImage) implements SlideBlock {
    }

    record VsTableSlide(
            @JsonPropertyDescription("Headline summarizing the A vs B comparison") String headline,
            @JsonPropertyDescription("Column header label for Option A") String optionALabel,
            @JsonPropertyDescription("Column header label for Option B") String optionBLabel,
            @JsonPropertyDescription("1 to 6 comparison rows") List<ComparisonRow> rows,
            @JsonPropertyDescription("Optional concise verdict stating when to pick A or B") String verdict,
            String backgroundImage) implements SlideBlock {
        public record ComparisonRow(
                @JsonPropertyDescription("Dimension being compared") String criterion,
                @JsonPropertyDescription("Option A value or behavior") String optionA,
                @JsonPropertyDescription("Option B value or behavior") String optionB,
                @JsonPropertyDescription("Winner marker: A, B, TIE, or null") String winner) {
        }
    }

    record HookStatSlide(
            @JsonPropertyDescription("Display variant: 'stat' or 'quote' (default 'stat')") String variant,
            @JsonPropertyDescription("Optional short uppercase kicker label") String kicker,
            @JsonPropertyDescription("Hero metric (e.g. '10x') or short punchy quote (<= 140 chars)") String value,
            @JsonPropertyDescription("Supporting headline or takeaway beneath the metric/quote") String headline,
            @JsonPropertyDescription("Optional source, benchmark note, or quote attribution") String attribution,
            String backgroundImage) implements SlideBlock {
    }

    record BentoGridSlide(
            @JsonPropertyDescription("Headline for the asymmetric Bento reference slide") String headline,
            @JsonPropertyDescription("2 to 3 asymmetric cells mixing 'stat', 'checklist', and 'snippet'") List<BentoCell> cells,
            @JsonPropertyDescription("Optional short bottom takeaway caption") String caption,
            String backgroundImage) implements SlideBlock {
        public record BentoCell(
                @JsonPropertyDescription("Cell variant: 'stat', 'checklist', or 'snippet'") String kind,
                @JsonPropertyDescription("Optional uppercase micro-label") String label,
                @JsonPropertyDescription("Optional cell heading") String title,
                @JsonPropertyDescription("Stat hero value when kind='stat'") String value,
                @JsonPropertyDescription("Supporting stat detail when kind='stat'") String detail,
                @JsonPropertyDescription("1 to 4 concise bullet strings when kind='checklist'") List<String> items,
                @JsonPropertyDescription("Code snippet without markdown fences (<= 10 lines) when kind='snippet'") String code,
                @JsonPropertyDescription("Language when kind='snippet'") String language,
                @JsonPropertyDescription("Optional tab filename when kind='snippet'") String fileName,
                @JsonPropertyDescription("Optional line-number toggle when kind='snippet'") Boolean showLineNumbers) {
        }
    }
}
