package com.instaworkflow.resumeapi.compiler;

import java.util.Map;

public interface TypstCompiler {
    byte[] compile(String typstTemplate, String dataJson, Map<String, String> theme);

    boolean isAvailable();
}
