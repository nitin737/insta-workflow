package com.instaworkflow.api.dto;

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
        @JsonSubTypes.Type(value = SlideBlock.QuickstartCtaSlide.class, name = "QUICKSTART_CTA")
})
public sealed interface SlideBlock permits
        SlideBlock.RepoHeroSlide,
        SlideBlock.PainCureSlide,
        SlideBlock.CodeDiffSlide,
        SlideBlock.DeepDiveGridSlide,
        SlideBlock.DiagramSlide,
        SlideBlock.QuickstartCtaSlide {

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
            List<CarouselData.Slide4.Point> points,
            String backgroundImage) implements SlideBlock {
    }

    record DiagramSlide(
            String headline,
            List<DiagramNode> nodes,
            List<DiagramEdge> edges,
            String caption,
            String backgroundImage) implements SlideBlock {
        public record DiagramNode(String id, String label, String sublabel, String kind) {
        }

        public record DiagramEdge(String from, String to, String label) {
        }
    }

    record QuickstartCtaSlide(
            String headline,
            String quickstart,
            String minimalSetup,
            String language,
            List<CarouselData.Slide5.Resource> resources,
            List<CarouselData.Slide5.Cta> ctas,
            String backgroundImage) implements SlideBlock {
    }
}
