package com.instaworkflow.resumeapi.template;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class LatexUtilsTest {

    private final LatexUtils latexUtils = new LatexUtils();

    @Test
    void escapeHandlesSpecialCharactersWithoutDoubleEscaping() {
        assertEquals("\\textbackslash{}", latexUtils.escape("\\"));
        assertEquals("\\textasciicircum{}", latexUtils.escape("^"));
        assertEquals("\\textasciitilde{}", latexUtils.escape("~"));
        assertEquals("\\{\\}\\$\\&\\#\\_\\%", latexUtils.escape("{}$&#_%"));
        assertEquals("\\%", latexUtils.escape("%"));
        assertEquals("a \\& b \\textbackslash{} c \\{d\\}", latexUtils.escape("a & b \\ c {d}"));
        assertEquals("", latexUtils.escape(null));
    }

    @Test
    void safeHexColorAcceptsOnlyValidSixDigitHex() {
        assertEquals("1A2B3C", latexUtils.safeHexColor("1a2b3c"));
        assertEquals("FF00AA", latexUtils.safeHexColor("#ff00aa"));
        assertEquals("000000", latexUtils.safeHexColor("000000}\\input{/etc/passwd}{"));
        assertEquals("000000", latexUtils.safeHexColor("not-a-color"));
        assertEquals("000000", latexUtils.safeHexColor(null));
    }
}
