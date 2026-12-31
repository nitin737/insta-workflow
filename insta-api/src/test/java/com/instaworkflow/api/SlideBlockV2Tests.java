package com.instaworkflow.api;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.dto.CarouselData;
import com.instaworkflow.api.dto.DeckFormat;
import com.instaworkflow.api.dto.ReelStoryboard;
import com.instaworkflow.api.dto.SlideBlock;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.service.CodeValidationService;
import com.instaworkflow.api.service.ReelStoryboardService;
import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.prompt.PromptTemplate;
import org.springframework.core.io.ClassPathResource;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;

class SlideBlockV2Tests {

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final CodeValidationService validationService = new CodeValidationService();

    @Test
    void jacksonRoundTripsAllThreeNewSlideBlockSubtypes() throws Exception {
        List<SlideBlock> blocks = List.of(
                new SlideBlock.StepCodeSlide(
                        1,
                        "Start a Context",
                        "Create a cancellable context with a short timeout.",
                        "ctx, cancel := context.WithTimeout(bg, time.Second)\ndefer cancel()",
                        "go",
                        "Always defer cancel to avoid leaks.",
                        "/background.png"),
                new SlideBlock.VsTableSlide(
                        "REST vs gRPC",
                        "REST",
                        "gRPC",
                        List.of(
                                new SlideBlock.VsTableSlide.ComparisonRow("Payload", "JSON", "Protobuf", "B"),
                                new SlideBlock.VsTableSlide.ComparisonRow("Browser", "Native", "Needs proxy", "A"),
                                new SlideBlock.VsTableSlide.ComparisonRow("Caching", "HTTP built-in", "Custom", "TIE")),
                        "Use gRPC internally and REST at the edge.",
                        "/background.png"),
                new SlideBlock.HookStatSlide(
                        "stat",
                        "BENCHMARK",
                        "10x",
                        "Faster serialization with binary framing.",
                        "Internal gRPC load test",
                        "/background.png"));

        String json = objectMapper.writerFor(new TypeReference<List<SlideBlock>>() {})
                .writeValueAsString(blocks);
        assertThat(json)
                .contains("\"type\":\"STEP_CODE\"")
                .contains("\"type\":\"VS_TABLE\"")
                .contains("\"type\":\"HOOK_STAT\"");

        List<SlideBlock> decoded = objectMapper.readValue(json, new TypeReference<>() {});
        assertThat(decoded).hasSize(3);
        assertThat(decoded.get(0)).isEqualTo(blocks.get(0));
        assertThat(decoded.get(1)).isEqualTo(blocks.get(1));
        assertThat(decoded.get(2)).isEqualTo(blocks.get(2));

        CarouselData deck = CarouselData.builder().topic("v2 roundtrip").slides(blocks).build();
        String deckJson = objectMapper.writeValueAsString(deck);
        CarouselData decodedDeck = objectMapper.readValue(deckJson, CarouselData.class);
        assertThat(decodedDeck.slides()).containsExactlyElementsOf(blocks);
    }

    @Test
    void sanitizeBlockHandlesStepCodeFencesDelimitersAndBounds() throws Exception {
        String fencedGo = "```go\npackage main\n\nfunc   hello(){\nfmt.Println(\"hi\")\n}\n```";
        SlideBlock.StepCodeSlide input = new SlideBlock.StepCodeSlide(
                1, "Step One", "Run this snippet.", fencedGo, "go", "Tip", "/bg.png");

        CodeValidationService.BlockSanitizeResult result = validationService.sanitizeBlock(input, true);
        assertThat(result.block()).isInstanceOf(SlideBlock.StepCodeSlide.class);
        SlideBlock.StepCodeSlide cleaned = (SlideBlock.StepCodeSlide) result.block();
        assertThat(cleaned.code()).doesNotContain("```");
        assertThat(cleaned.code()).contains("package main");
        assertThat(result.warnings()).isEmpty();
        if (isGofmtAvailable()) {
            assertThat(cleaned.code()).contains("func hello() {");
        }

        String longUnbalanced = "func broken() {\n" + "x := 1\n".repeat(14);
        SlideBlock.StepCodeSlide invalid = new SlideBlock.StepCodeSlide(
                11, "Too Big", "a".repeat(221), longUnbalanced, "go", null, null);
        CodeValidationService.BlockSanitizeResult invalidResult = validationService.sanitizeBlock(invalid, true);
        SlideBlock.StepCodeSlide clampedInvalid = (SlideBlock.StepCodeSlide) invalidResult.block();
        assertThat(clampedInvalid.stepNumber()).isEqualTo(10);
        assertThat(invalidResult.warnings())
                .anyMatch(w -> w.contains("stepNumber") && w.contains("clamped"))
                .anyMatch(w -> w.contains("instruction"))
                .anyMatch(w -> w.contains("unbalanced"))
                .anyMatch(w -> w.contains("10 lines"));

        // Missing/null stepNumber deserializes to null (not 0) and defaults cleanly to 1
        SlideBlock missingStep = objectMapper.readValue(
                "{\"type\":\"STEP_CODE\",\"headline\":\"Missing step\",\"code\":\"x := 1\",\"language\":\"go\"}",
                SlideBlock.class);
        assertThat(((SlideBlock.StepCodeSlide) missingStep).stepNumber()).isNull();
        CodeValidationService.BlockSanitizeResult missingStepRes = validationService.sanitizeBlock(missingStep, true);
        assertThat(((SlideBlock.StepCodeSlide) missingStepRes.block()).stepNumber()).isEqualTo(1);
        assertThat(missingStepRes.warnings()).anyMatch(w -> w.contains("defaulting to 1"));
    }

    @Test
    void sanitizeBlockHandlesBentoGridAndDiagramRoleDirection() {
        SlideBlock.BentoGridSlide bento = new SlideBlock.BentoGridSlide(
                "Cheat Sheet",
                java.util.List.of(
                        new SlideBlock.BentoGridSlide.BentoCell("stat", "WIN", "Faster", "3.4x", "p99", null, null, null, null, null),
                        new SlideBlock.BentoGridSlide.BentoCell("checklist", "CHECKS", "Rules", null, null, java.util.List.of("a", "b", "c", "d", "e"), null, null, null, null),
                        new SlideBlock.BentoGridSlide.BentoCell("snippet", "GO", "Code", null, null, null, "x := 1\n".repeat(11), "go", "main.go", true),
                        new SlideBlock.BentoGridSlide.BentoCell("stat", "EXTRA", "Drop", "0", "", null, null, null, null, null)),
                "Save this",
                null);
        CodeValidationService.BlockSanitizeResult bentoRes = validationService.sanitizeBlock(bento, true);
        SlideBlock.BentoGridSlide cleanedBento = (SlideBlock.BentoGridSlide) bentoRes.block();
        assertThat(cleanedBento.cells()).hasSize(3);
        assertThat(cleanedBento.cells().get(1).items()).hasSize(4);
        assertThat(bentoRes.warnings())
                .anyMatch(w -> w.contains("exceeds 3 cells"))
                .anyMatch(w -> w.contains("exceeds 4 items"))
                .anyMatch(w -> w.contains("exceeds 10 lines"));

        SlideBlock.DiagramSlide diagram = new SlideBlock.DiagramSlide(
                "Flow",
                java.util.List.of(
                        new SlideBlock.DiagramSlide.DiagramNode("a", "API", "Go", "primary", "api", 0),
                        new SlideBlock.DiagramSlide.DiagramNode("b", "Bad", "Node", "neutral", "invalid-role", 1)),
                java.util.List.of(new SlideBlock.DiagramSlide.DiagramEdge("a", "b", "call")),
                "Cap",
                "diag",
                null);
        CodeValidationService.BlockSanitizeResult diagRes = validationService.sanitizeBlock(diagram, true);
        SlideBlock.DiagramSlide cleanedDiag = (SlideBlock.DiagramSlide) diagRes.block();
        assertThat(cleanedDiag.direction()).isEqualTo("LR");
        assertThat(cleanedDiag.nodes().get(0).role()).isEqualTo("api");
        assertThat(cleanedDiag.nodes().get(1).role()).isNull();
        assertThat(diagRes.warnings())
                .anyMatch(w -> w.contains("direction should be LR or TB"))
                .anyMatch(w -> w.contains("role should be db, cache, queue, api, or client"));
    }

    @Test
    void sanitizeBlockAlsoHandlesCodeDiffAndQuickstartCta() {
        SlideBlock.CodeDiffSlide diff = new SlideBlock.CodeDiffSlide(
                "Diff", "```go\na := 1\n```", "```go\nb := (2\n```", "Note", "go", null);
        CodeValidationService.BlockSanitizeResult diffRes = validationService.sanitizeBlock(diff, true);
        SlideBlock.CodeDiffSlide cleanedDiff = (SlideBlock.CodeDiffSlide) diffRes.block();
        assertThat(cleanedDiff.beforeCode()).doesNotContain("```").isEqualTo("a := 1");
        assertThat(cleanedDiff.afterCode()).doesNotContain("```");
        assertThat(diffRes.warnings()).anyMatch(w -> w.contains("afterCode") && w.contains("unbalanced"));

        SlideBlock.QuickstartCtaSlide cta = new SlideBlock.QuickstartCtaSlide(
                "Start", "go get example/pkg", "```bash\ngo test ./...\n```", "bash",
                List.of(), List.of(), null);
        CodeValidationService.BlockSanitizeResult ctaRes = validationService.sanitizeBlock(cta, true);
        SlideBlock.QuickstartCtaSlide cleanedCta = (SlideBlock.QuickstartCtaSlide) ctaRes.block();
        assertThat(cleanedCta.minimalSetup()).isEqualTo("go test ./...");
        assertThat(ctaRes.warnings()).isEmpty();
    }

    @Test
    void sanitizeBlockNormalizesAndWarnsVsTableAndHookStat() {
        SlideBlock.VsTableSlide vs = new SlideBlock.VsTableSlide(
                "A vs B", "A", "B",
                List.of(
                        new SlideBlock.VsTableSlide.ComparisonRow("Speed", "Fast", "Faster", "b"),
                        new SlideBlock.VsTableSlide.ComparisonRow("Cost", "Low", "High", "invalid"),
                        new SlideBlock.VsTableSlide.ComparisonRow("DX", "Good", "Good", "tie"),
                        new SlideBlock.VsTableSlide.ComparisonRow("R4", "1", "2", " "),
                        new SlideBlock.VsTableSlide.ComparisonRow("R5", "1", "2", null),
                        new SlideBlock.VsTableSlide.ComparisonRow("R6", "1", "2", "A"),
                        new SlideBlock.VsTableSlide.ComparisonRow("R7", "1", "2", "B")),
                "Pick based on latency.", null);
        CodeValidationService.BlockSanitizeResult vsRes = validationService.sanitizeBlock(vs, true);
        SlideBlock.VsTableSlide cleanedVs = (SlideBlock.VsTableSlide) vsRes.block();
        assertThat(cleanedVs.rows()).hasSize(6);
        assertThat(cleanedVs.rows().get(0).winner()).isEqualTo("B");
        assertThat(cleanedVs.rows().get(1).winner()).isNull();
        assertThat(cleanedVs.rows().get(2).winner()).isEqualTo("TIE");
        assertThat(cleanedVs.rows().get(3).winner()).isNull();
        assertThat(vsRes.warnings())
                .anyMatch(w -> w.contains("truncated to 6"))
                .anyMatch(w -> w.contains("winner"));

        SlideBlock.HookStatSlide hook = new SlideBlock.HookStatSlide(
                "  ", "NOTE", "q".repeat(141), "Too long value", "Source", null);
        CodeValidationService.BlockSanitizeResult hookRes = validationService.sanitizeBlock(hook, true);
        SlideBlock.HookStatSlide cleanedHook = (SlideBlock.HookStatSlide) hookRes.block();
        assertThat(cleanedHook.variant()).isEqualTo("stat");
        assertThat(cleanedHook.value()).hasSize(140);
        assertThat(hookRes.warnings()).anyMatch(w -> w.contains("truncated to 140"));

        SlideBlock.HookStatSlide badVariant = new SlideBlock.HookStatSlide(
                "banner", null, "42%", "Valid", null, null);
        CodeValidationService.BlockSanitizeResult badVariantRes = validationService.sanitizeBlock(badVariant, true);
        assertThat(((SlideBlock.HookStatSlide) badVariantRes.block()).variant()).isEqualTo("stat");
        assertThat(badVariantRes.warnings()).anyMatch(w -> w.contains("variant"));
    }

    @Test
    void sanitizeAndValidateProcessesV2BlocksInVariableDeck() {
        CarouselData data = CarouselData.builder()
                .topic("Go Tutorial")
                .slides(List.of(
                        new SlideBlock.HookStatSlide(null, "TIP", "3x", "Cleaner handlers", null, null),
                        new SlideBlock.StepCodeSlide(1, "Wire Route", "Register handler.", "```go\nmux.Handle(\"/\", h)\n```", "go", null, null),
                        new SlideBlock.VsTableSlide("Mux vs Chi", "net/http", "chi",
                                List.of(new SlideBlock.VsTableSlide.ComparisonRow("Deps", "0", "1", "A")),
                                "Stdlib handles most apps.", null)))
                .build();

        CodeValidationService.ValidationResult result =
                validationService.sanitizeAndValidate(data, "Go Bites", DeckFormat.TUTORIAL);

        SlideBlock.HookStatSlide hook = (SlideBlock.HookStatSlide) result.data().slides().get(0);
        SlideBlock.StepCodeSlide step = (SlideBlock.StepCodeSlide) result.data().slides().get(1);
        assertThat(hook.variant()).isEqualTo("stat");
        assertThat(step.code()).isEqualTo("mux.Handle(\"/\", h)");
        assertThat(result.warnings()).isEmpty();
    }

    @Test
    void reelStoryboardServiceRepurposesAllThreeNewSlideBlocksWithoutDroppingSlidesOrCallingLlm() throws Exception {
        ChatModel chatModel = mock(ChatModel.class);
        ReelStoryboardService storyboardService = new ReelStoryboardService(chatModel);

        String longHeadline = "H".repeat(125);
        CarouselData deck = CarouselData.builder()
                .topic("Go 1.24 Patterns")
                .caption("Short caption")
                .hashtags(List.of("golang", "backend"))
                .slides(List.of(
                        new SlideBlock.HookStatSlide(
                                "", "METRIC", "4.2×", longHeadline, "Benchmarks", "/bg.png"),
                        new SlideBlock.StepCodeSlide(
                                1, "Add Middleware", "Wrap handler cleanly.",
                                "```go\nfunc wrap(h http.Handler) http.Handler { return h }\n```",
                                "go", "Zero deps", "/bg.png"),
                        new SlideBlock.VsTableSlide(
                                "Channels vs Mutex", "Channels", "Mutex",
                                List.of(new SlideBlock.VsTableSlide.ComparisonRow("Use case", "Ownership", "Shared state", "TIE")),
                                "Pick the simpler tool.", "/bg.png")))
                .build();

        Job source = new Job();
        source.setId(UUID.randomUUID());
        source.setTopic(deck.topic());
        source.setCaption(deck.caption());
        source.setCarouselJson(objectMapper.writeValueAsString(deck));

        ReelStoryboard storyboard = storyboardService.buildFromCarousel(source, 15.0, "none", false);

        verifyNoInteractions(chatModel);
        assertThat(storyboard.scenes()).hasSize(3);

        ReelStoryboard.ReelScene hookScene = storyboard.scenes().get(0);
        assertThat(hookScene.headline()).hasSize(ReelStoryboardService.MAX_HEADLINE_LENGTH);
        assertThat(hookScene.code()).isNull();
        assertThat(hookScene.language()).isNull();
        assertThat(((SlideBlock.HookStatSlide) hookScene.slideBlock()).variant()).isEqualTo("stat");

        ReelStoryboard.ReelScene stepScene = storyboard.scenes().get(1);
        assertThat(stepScene.headline()).isEqualTo("Add Middleware");
        assertThat(stepScene.code()).doesNotContain("```").contains("func wrap");
        assertThat(stepScene.language()).isEqualTo("go");

        ReelStoryboard.ReelScene vsScene = storyboard.scenes().get(2);
        assertThat(vsScene.headline()).isEqualTo("Channels vs Mutex");
        assertThat(vsScene.code()).isNull();
        assertThat(vsScene.language()).isNull();
        assertThat(vsScene.slideBlock()).isInstanceOf(SlideBlock.VsTableSlide.class);
    }

    @Test
    void deckPromptsDocumentNewArchetypesAndRenderCleanlyThroughStringTemplate() throws Exception {
        for (String name : List.of(
                "prompts/deck-tutorial-prompt.st",
                "prompts/deck-comparison-prompt.st",
                "prompts/deck-listicle-prompt.st")) {
            String rendered = new PromptTemplate(new ClassPathResource(name)).render(Map.of(
                    "topic", "Go Contexts",
                    "pillar", "Go Bites",
                    "tone", "educational",
                    "slideCount", 6,
                    "format", "{}"));
            assertThat(rendered).contains("HOOK_STAT", "<= 140");
            if (name.contains("comparison")) {
                assertThat(rendered).contains("VS_TABLE", "<= 6");
            } else {
                assertThat(rendered).contains("STEP_CODE", "<= 14");
            }
        }
    }

    private static boolean isGofmtAvailable() {
        try {
            Process proc = new ProcessBuilder("gofmt").redirectErrorStream(true).start();
            try (var os = proc.getOutputStream()) {
                os.write("package p\n".getBytes(StandardCharsets.UTF_8));
            }
            return proc.waitFor(2, java.util.concurrent.TimeUnit.SECONDS) && proc.exitValue() == 0;
        } catch (Exception ignored) {
            return false;
        }
    }
}
