package com.instaworkflow.resumeapi.template;

import org.springframework.stereotype.Component;

@Component("latexUtils")
public class LatexUtils {
    
    private static final java.util.regex.Pattern HEX_COLOR = java.util.regex.Pattern.compile("^[0-9A-Fa-f]{6}$");

    public String escape(String input) {
        if (input == null) {
            return "";
        }
        StringBuilder sb = new StringBuilder(input.length() + 16);
        for (int i = 0; i < input.length(); i++) {
            char c = input.charAt(i);
            switch (c) {
                case '\\' -> sb.append("\\textbackslash{}");
                case '{' -> sb.append("\\{");
                case '}' -> sb.append("\\}");
                case '$' -> sb.append("\\$");
                case '&' -> sb.append("\\&");
                case '#' -> sb.append("\\#");
                case '^' -> sb.append("\\textasciicircum{}");
                case '_' -> sb.append("\\_");
                case '~' -> sb.append("\\textasciitilde{}");
                case '%' -> sb.append("\\%");
                default -> sb.append(c);
            }
        }
        return sb.toString();
    }

    public String safeHexColor(String input) {
        if (input == null) {
            return "000000";
        }
        String normalized = input.trim();
        if (normalized.startsWith("#")) {
            normalized = normalized.substring(1);
        }
        return HEX_COLOR.matcher(normalized).matches() ? normalized.toUpperCase(java.util.Locale.ROOT) : "000000";
    }
}
