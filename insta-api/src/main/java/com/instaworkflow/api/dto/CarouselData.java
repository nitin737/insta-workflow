package com.instaworkflow.api.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonPropertyDescription;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import lombok.Builder;

import java.util.List;

/**
 * Strongly-typed carousel payload matching the 5-slide JSON schema (plus optional
 * polymorphic {@link SlideBlock} layouts). Field names such as {@code langGoPct},
 * {@code langOtherPct}, and {@code desc} are retained for wire compatibility with
 * the {@code renderer} SSR sidecar, Thymeleaf {@code v1} templates, and UI.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
@Builder(toBuilder = true)
public record CarouselData(
        @JsonPropertyDescription("Name of the library or topic") String topic,
        @JsonPropertyDescription("Engaging Instagram caption summarizing the carousel with a hook and question for comments") String caption,
        @Size(min = 5, max = 8) @JsonPropertyDescription("5 to 8 relevant technical hashtags without the # prefix") List<String> hashtags,
        @Valid Slide1 slide1,
        @Valid Slide2 slide2,
        @Valid Slide3 slide3,
        @Valid Slide4 slide4,
        @Valid Slide5 slide5,
        @JsonPropertyDescription("Optional polymorphic slides list when using dynamic slide layouts") List<SlideBlock> slides) {

    public sealed interface Slide permits Slide1, TitledSlide {
        String backgroundImage();
    }

    public sealed interface TitledSlide extends Slide permits Slide2, Slide3, Slide4, Slide5 {
        String headline();
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    @Builder(toBuilder = true)
    public record Slide1(
            @JsonPropertyDescription("Repository owner username") String owner,
            @JsonPropertyDescription("Repository name") String repo,
            @JsonPropertyDescription("Formatted star count, e.g. 39k") String stars,
            @JsonPropertyDescription("Repository display name") String bigTitle,
            @JsonPropertyDescription("Primary language or ecosystem") String highlightedText,
            @JsonPropertyDescription("Short repository subtitle or description") String description,
            @JsonPropertyDescription("Longer description of what the library does and who uses it") String about,
            @JsonPropertyDescription("Relevant repository topic tags") List<String> tags,
            @JsonPropertyDescription("SPDX license identifier, e.g. Apache-2.0") String license,
            @JsonPropertyDescription("Maintenance status, e.g. Active") String activity,
            @Min(0) @JsonPropertyDescription("Watchers count, e.g. 580") int watchers,
            @Min(0) @JsonPropertyDescription("Forks count, e.g. 2900") int forks,
            @JsonPropertyDescription("Latest release tag, e.g. v1.x.x") String latestRelease,
            @Min(0) @JsonPropertyDescription("Contributors count, e.g. 280") int contributorsCount,
            @DecimalMin("0.0") @DecimalMax("100.0") @JsonPropertyDescription("Primary language percentage, e.g. 98.7") double langGoPct,
            @DecimalMin("0.0") @DecimalMax("100.0") @JsonPropertyDescription("Other languages percentage, e.g. 1.3") double langOtherPct,
            @JsonPropertyDescription("Background image path, e.g. /slide1-bg.jpg") String backgroundImage,
            @JsonPropertyDescription("Optional top contributor avatar URLs") List<String> contributorAvatars) implements Slide {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    @Builder(toBuilder = true)
    public record Slide2(
            @JsonPropertyDescription("Headline for pain and cure slide") String headline,
            @JsonPropertyDescription("Common pain developers face without this tool") String pain,
            @JsonPropertyDescription("Concise cure explaining how this tool solves it") String cure,
            @Size(min = 3, max = 3) @JsonPropertyDescription("Exactly 3 key features highlighting its benefits") List<String> features,
            @JsonPropertyDescription("Background image path, e.g. /background.png") String backgroundImage) implements TitledSlide {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    @Builder(toBuilder = true)
    public record Slide3(
            @JsonPropertyDescription("Headline for before and after slide") String headline,
            @JsonPropertyDescription("Heavy or manual code snippet before adopting the library") String beforeCode,
            @JsonPropertyDescription("Concise code snippet showing the library solution") String afterCode,
            @JsonPropertyDescription("Takeaway sentence summarizing the impact") String takeaway,
            @JsonPropertyDescription("Background image path, e.g. /background.png") String backgroundImage) implements TitledSlide {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    @Builder(toBuilder = true)
    public record Slide4(
            @JsonPropertyDescription("Headline for features deep dive slide") String headline,
            @Size(min = 4, max = 4) @Valid @JsonPropertyDescription("Exactly 4 technical advantages or design philosophy points") List<SlidePoint> points,
            @JsonPropertyDescription("Background image path, e.g. /background.png") String backgroundImage) implements TitledSlide {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    @Builder(toBuilder = true)
    public record Slide5(
            @JsonPropertyDescription("Closing headline") String headline,
            @JsonPropertyDescription("One-liner quickstart terminal command") String quickstart,
            @JsonPropertyDescription("Minimal code snippet showing integration in the library's primary language") String minimalSetup,
            @Size(min = 2, max = 2) @Valid @JsonPropertyDescription("Exactly 2 resource links (website/docs and GitHub)") List<SlideResource> resources,
            @Size(min = 4, max = 4) @Valid @JsonPropertyDescription("Exactly 4 call-to-actions with emoji icons") List<SlideCta> ctas,
            @JsonPropertyDescription("Background image path, e.g. /background.png") String backgroundImage) implements TitledSlide {
    }
}
