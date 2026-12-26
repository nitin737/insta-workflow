package com.instaworkflow.api.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonPropertyDescription;
import jakarta.validation.constraints.Size;

import java.util.List;

/**
 * Non-repo dynamic deck schema wrapper for {@code BeanOutputConverter}.
 * Keeps LLM output focused on polymorphic {@code slides[]} without populating
 * legacy {@code slide1}-{@code slide5} fields.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record DynamicDeckPayload(
        @JsonPropertyDescription("Title of the technical topic") String topic,
        @JsonPropertyDescription("Engaging Instagram caption summarizing the carousel with a hook and question for comments") String caption,
        @Size(min = 5, max = 8) @JsonPropertyDescription("5 to 8 relevant technical hashtags without the # prefix") List<String> hashtags,
        @JsonPropertyDescription("Ordered list of polymorphic SlideBlock objects (3 to 10 slides)") List<SlideBlock> slides) {

    public CarouselData toCarouselData(String fallbackTopic) {
        String effectiveTopic = (topic != null && !topic.isBlank()) ? topic : fallbackTopic;
        return CarouselData.builder()
                .topic(effectiveTopic)
                .caption(caption)
                .hashtags(hashtags)
                .slides(slides)
                .build();
    }
}
