import React from 'react';
import ReactDOMServer from 'react-dom/server';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import QRCode from 'qrcode';

import ModernSlide from '../templates/modern/Slide';
import Slide1 from '../templates/slide1/Slide1';
import Slide2 from '../templates/slide2/Slide2';
import Slide3 from '../templates/slide3/Slide3';
import Slide4 from '../templates/slide4/Slide4';
import Slide5, { resolveCodeMeta } from '../templates/slide5/Slide5';
import DiagramSlide from '../templates/diagram/DiagramSlide';
import StepCodeSlide from '../templates/step-code/StepCodeSlide';
import VsTableSlide from '../templates/vs-table/VsTableSlide';
import HookStatSlide from '../templates/hook-stat/HookStatSlide';
import BentoGridSlide from '../templates/bento-grid/BentoGridSlide';
import {
  resolveBgStyle,
  resolveFontPair,
  resolveTheme,
  resolveThemePreset,
  sanitizeLogoDataUrl,
  shikiThemeForPreset,
  themeToCss,
  type BrandPayload,
  type FontPair,
  type ThemeTokens,
} from '../themes';
import { highlightCodeHtml, highlightDiffHtml } from '../utils/shikiHighlighter';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SRC_ROOT = path.resolve(__dirname, '..');
const ASSETS_DIR = path.join(SRC_ROOT, 'assets');
const FONTS_DIR = path.join(ASSETS_DIR, 'fonts');

interface FontFaceSpec {
  family: string;
  weight: number;
  file: string;
}

const FONT_PAIR_FACES: Record<FontPair, FontFaceSpec[]> = {
  'space-jetbrains': [
    { family: 'Space Grotesk', weight: 500, file: 'space-grotesk-500.woff2' },
    { family: 'Space Grotesk', weight: 700, file: 'space-grotesk-700.woff2' },
    { family: 'JetBrains Mono', weight: 400, file: 'jetbrains-mono-400.woff2' },
    { family: 'JetBrains Mono', weight: 600, file: 'jetbrains-mono-600.woff2' },
    { family: 'JetBrains Mono', weight: 700, file: 'jetbrains-mono-700.woff2' },
  ],
  'editorial-mono': [
    { family: 'Lora', weight: 600, file: 'lora-600.woff2' },
    { family: 'Lora', weight: 700, file: 'lora-700.woff2' },
    { family: 'JetBrains Mono', weight: 400, file: 'jetbrains-mono-400.woff2' },
    { family: 'JetBrains Mono', weight: 600, file: 'jetbrains-mono-600.woff2' },
    { family: 'JetBrains Mono', weight: 700, file: 'jetbrains-mono-700.woff2' },
  ],
  'system-mono': [],
};

const templates: Record<string, React.FC<any>> = {
  modern: ModernSlide,
  slide1: Slide1,
  slide2: Slide2,
  slide3: Slide3,
  slide4: Slide4,
  slide5: Slide5,
  diagram: DiagramSlide,
  'step-code': StepCodeSlide,
  'vs-table': VsTableSlide,
  'hook-stat': HookStatSlide,
  'bento-grid': BentoGridSlide,
};

const TYPE_TO_TEMPLATE: Record<string, string> = {
  REPO_HERO: 'slide1',
  PAIN_CURE: 'slide2',
  CODE_DIFF: 'slide3',
  DEEP_DIVE_GRID: 'slide4',
  QUICKSTART_CTA: 'slide5',
  DIAGRAM: 'diagram',
  STEP_CODE: 'step-code',
  VS_TABLE: 'vs-table',
  HOOK_STAT: 'hook-stat',
  BENTO_GRID: 'bento-grid',
  MODERN: 'modern',
};

const assetCache = new Map<string, string>();
const cssCache = new Map<string, string>();
const fontCssCache = new Map<FontPair, string>();

function loadFontFaceCss(fontPair: FontPair): string {
  const resolved = resolveFontPair(fontPair, 'space-jetbrains');
  if (fontCssCache.has(resolved)) {
    return fontCssCache.get(resolved)!;
  }
  const specs = FONT_PAIR_FACES[resolved];
  if (!specs || specs.length === 0) {
    fontCssCache.set(resolved, '');
    return '';
  }
  const rules: string[] = [];
  for (const spec of specs) {
    const filePath = path.join(FONTS_DIR, spec.file);
    if (!fs.existsSync(filePath)) {
      continue;
    }
    const b64 = fs.readFileSync(filePath).toString('base64');
    rules.push(`@font-face {
  font-family: '${spec.family}';
  font-style: normal;
  font-weight: ${spec.weight};
  font-display: swap;
  src: url('data:font/woff2;base64,${b64}') format('woff2');
}`);
  }
  const css = rules.join('\n');
  fontCssCache.set(resolved, css);
  return css;
}

function loadAssetDataUri(filename: string): string {
  if (assetCache.has(filename)) {
    return assetCache.get(filename)!;
  }
  const filePath = path.join(ASSETS_DIR, filename);
  if (!fs.existsSync(filePath)) {
    return '';
  }
  const ext = path.extname(filename).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : 'image/jpeg';
  const b64 = fs.readFileSync(filePath).toString('base64');
  const uri = `data:${mime};base64,${b64}`;
  assetCache.set(filename, uri);
  return uri;
}

function resolveBackgroundAsset(bg?: string, isSlide1 = false): string {
  if (bg && (bg.startsWith('data:image/png;base64,') || bg.startsWith('data:image/jpeg;base64,') || bg.startsWith('data:image/webp;base64,') || bg.startsWith('https://'))) {
    if (!/['"()\\<>\r\n]/.test(bg)) {
      return bg;
    }
  }
  if (bg && (bg.includes('other') || bg.includes('other-bg'))) {
    return loadAssetDataUri('other-slide-bg.jpg') || loadAssetDataUri('slide1-bg.jpg');
  }
  if (isSlide1) {
    return loadAssetDataUri('slide1-bg.jpg') || loadAssetDataUri('other-slide-bg.jpg');
  }
  return loadAssetDataUri('other-slide-bg.jpg') || loadAssetDataUri('slide1-bg.jpg');
}

function loadTemplateCss(templateName: string): string {
  if (cssCache.has(templateName)) {
    return cssCache.get(templateName)!;
  }
  const cssPath = path.join(SRC_ROOT, 'templates', templateName, 'styles.css');
  if (!fs.existsSync(cssPath)) {
    return '';
  }
  const raw = fs.readFileSync(cssPath, 'utf8')
    .replace(/@tailwind\s+[^;]+;/g, '');
  cssCache.set(templateName, raw);
  return raw;
}

async function buildQrDataUri(payload: CarouselRenderRequest): Promise<string> {
  let targetUrl = '';
  if (payload.slide1?.owner && payload.slide1?.repo) {
    targetUrl = `https://github.com/${payload.slide1.owner}/${payload.slide1.repo}`;
  } else if (Array.isArray(payload.slides) && payload.slides.length > 0) {
    const hero = payload.slides.find((s) => s.type === 'REPO_HERO' && s.owner && s.repo);
    if (hero) {
      targetUrl = `https://github.com/${hero.owner}/${hero.repo}`;
    } else {
      return '';
    }
  }
  if (!targetUrl && payload.topic && payload.topic.includes('/')) {
    targetUrl = `https://github.com/${payload.topic.trim()}`;
  }
  if (!targetUrl) {
    return '';
  }
  try {
    return await QRCode.toDataURL(targetUrl, {
      margin: 1,
      width: 180,
      color: { dark: '#0B0F19', light: '#F8FAFC' },
    });
  } catch {
    return '';
  }
}

export type RenderTemplateOptions = {
  templateName: string;
  data: any;
  cssPath?: string;
  isTemplate?: boolean;
};

export async function renderTemplate({ templateName, data, cssPath, isTemplate = false }: RenderTemplateOptions) {
  const Component = templates[templateName];
  if (!Component) {
    throw new Error(`Template ${templateName} not found`);
  }

  const html = ReactDOMServer.renderToStaticMarkup(<Component {...data} isTemplate={isTemplate} />);

  let css = '';
  if (cssPath && fs.existsSync(cssPath)) {
    css = fs.readFileSync(cssPath, 'utf8');
  }

  return buildHtmlDocument(html, css);
}

export interface CarouselRenderRequest {
  topic?: string;
  pillar?: string;
  tone?: string;
  templateName?: string;
  format?: 'carousel' | 'pdf' | 'reel' | 'single' | 'story';
  aspectRatio?: '1:1' | '4:5' | '9:16' | string;
  handle?: string;
  theme?: Partial<ThemeTokens>;
  brand?: BrandPayload;
  slides?: Array<{ type: string; [key: string]: any }>;
  slide1?: Record<string, any>;
  slide2?: Record<string, any>;
  slide3?: Record<string, any>;
  slide4?: Record<string, any>;
  slide5?: Record<string, any>;
}

export interface CarouselRenderResult {
  html: string;
  slideCount: number;
  slideIds: string[];
  theme: ThemeTokens;
  format: string;
  aspectRatio?: string;
  width?: number;
  height?: number;
}

const VALID_FORMATS = new Set(['carousel', 'pdf', 'reel', 'single', 'story']);
const ASPECT_DIMENSIONS: Record<string, { width: number; height: number }> = {
  '1:1': { width: 1080, height: 1080 },
  '4:5': { width: 1080, height: 1350 },
  '9:16': { width: 1080, height: 1920 },
};
const STORY_SAFE_ZONE_PX = 260;

const DEFAULT_CAROUSEL_ASPECT = '4:5';

function resolveStaticAspect(
  format: string,
  rawAspectRatio?: unknown
): { aspectRatio: string; width: number; height: number } | null {
  if (rawAspectRatio !== undefined && rawAspectRatio !== null && typeof rawAspectRatio !== 'string') {
    throw new Error(`Invalid 'aspectRatio' value: expected string.`);
  }
  const trimmed = (rawAspectRatio || '').trim();
  if (format === 'carousel' || format === 'pdf') {
    const ratio = trimmed || DEFAULT_CAROUSEL_ASPECT;
    if (ratio !== '1:1' && ratio !== '4:5') {
      throw new Error(`Invalid 'aspectRatio' value '${ratio}' for format '${format}'. Supported values: 1:1, 4:5.`);
    }
    return { aspectRatio: ratio, ...ASPECT_DIMENSIONS[ratio] };
  }
  if (format !== 'single' && format !== 'story') {
    if (trimmed !== '') {
      throw new Error(
        `Invalid 'aspectRatio' value '${trimmed}' for format '${format}'. Aspect ratio presets apply only to 'carousel', 'pdf', 'single', and 'story'.`
      );
    }
    return null;
  }

  if (format === 'story') {
    const ratio = trimmed || '9:16';
    if (ratio !== '9:16') {
      throw new Error(`Invalid 'aspectRatio' value '${ratio}' for format 'story'. Supported value: 9:16.`);
    }
    return { aspectRatio: ratio, ...ASPECT_DIMENSIONS[ratio] };
  }

  const ratio = trimmed || '4:5';
  if (ratio !== '1:1' && ratio !== '4:5') {
    throw new Error(`Invalid 'aspectRatio' value '${ratio}' for format 'single'. Supported values: 1:1, 4:5.`);
  }
  return { aspectRatio: ratio, ...ASPECT_DIMENSIONS[ratio] };
}

export async function renderCarouselHtml(payload: CarouselRenderRequest): Promise<CarouselRenderResult> {
  const brand = payload.brand;
  const effectiveThemePreset = resolveThemePreset(brand?.themePreset ?? payload.theme?.themePreset, 'obsidian-bento');
  const effectiveBgStyle = resolveBgStyle(brand?.bgStyle ?? payload.theme?.bgStyle, effectiveThemePreset === 'obsidian-bento' ? 'grid' : 'solid');
  const effectiveFontPair = resolveFontPair(brand?.fontPair ?? payload.theme?.fontPair, effectiveThemePreset === 'editorial-paper' ? 'editorial-mono' : 'space-jetbrains');
  const theme = resolveTheme(payload.pillar, payload.tone, {
    ...payload.theme,
    bgStyle: effectiveBgStyle,
    fontPair: effectiveFontPair,
    themePreset: effectiveThemePreset,
  });
  const shikiTheme = shikiThemeForPreset(theme.themePreset);
  const isCustomBrandKit = brand?.isCustom === true;
  const safeLogoDataUrl = sanitizeLogoDataUrl(brand?.logoDataUrl);
  const brandCtaFooter = typeof brand?.ctaFooter === 'string' ? brand.ctaFooter.trim() : '';
  const hasBrandObject = brand !== undefined && brand !== null;

  const format = payload.format || 'carousel';
  if (!VALID_FORMATS.has(format)) {
    throw new Error(`Invalid 'format' value '${format}'. Supported values: carousel, pdf, reel, single, story.`);
  }
  const isSingleFrame = format === 'single' || format === 'story';
  const staticSpec = resolveStaticAspect(format, payload.aspectRatio);

  const normalizedSlides: Array<{ templateKey: string; props: Record<string, any> }> = [];

  if (Array.isArray(payload.slides) && payload.slides.length > 0) {
    for (const s of payload.slides) {
      const templateKey = TYPE_TO_TEMPLATE[s.type] || s.type || 'modern';
      normalizedSlides.push({ templateKey, props: s });
    }
  } else {
    const legacy = [
      { key: 'slide1', data: payload.slide1 },
      { key: 'slide2', data: payload.slide2 },
      { key: 'slide3', data: payload.slide3 },
      { key: 'slide4', data: payload.slide4 },
      { key: 'slide5', data: payload.slide5 },
    ];
    for (const item of legacy) {
      if (item.data) {
        normalizedSlides.push({ templateKey: item.key, props: item.data });
      }
    }
  }

  if (normalizedSlides.length === 0) {
    throw new Error('No slides provided in render payload');
  }

  const slidesToRender = isSingleFrame ? normalizedSlides.slice(0, 1) : normalizedSlides;

  const qrCodeDataUri = await buildQrDataUri(payload);
  const totalSlides = slidesToRender.length;
  const usedTemplates = new Set<string>(['slide1']);
  const slideFragments: string[] = [];
  const slideIds: string[] = [];

  const brandHandle = typeof brand?.handle === 'string' ? brand.handle.trim() : '';
  const payloadHandle = typeof payload.handle === 'string' ? payload.handle.trim() : '';
  const defaultHandle =
    brandHandle || payloadHandle || (payload.slide1?.owner ? `@${payload.slide1.owner}` : '@golang_verse');

  // Pre-highlight all code blocks asynchronously via SSR Shiki before synchronous renderToStaticMarkup
  const highlightedPropsList: Array<Record<string, any>> = await Promise.all(
    slidesToRender.map(async (item) => {
      const lang = item.props.language || theme.language || 'go';
      if (item.templateKey === 'slide3') {
        const beforeCode = typeof item.props.beforeCode === 'string' ? item.props.beforeCode : '';
        const afterCode = typeof item.props.afterCode === 'string' ? item.props.afterCode : '';
        const highlightedHtml = (beforeCode || afterCode)
          ? await highlightDiffHtml({ beforeCode, afterCode, language: lang, theme: shikiTheme })
          : undefined;
        return highlightedHtml ? { highlightedHtml } : {};
      }
      if (item.templateKey === 'slide5') {
        const minimalSetup = typeof item.props.minimalSetup === 'string' ? item.props.minimalSetup : '';
        if (!minimalSetup) return {};
        const meta = resolveCodeMeta(item.props.language || theme.language, minimalSetup, item.props.fileName);
        const highlightedHtml = await highlightCodeHtml({
          code: minimalSetup,
          language: meta.highlight,
          theme: shikiTheme,
        });
        return { highlightedHtml };
      }
      if (item.templateKey === 'step-code') {
        const code = typeof item.props.code === 'string' ? item.props.code : '';
        if (!code) return {};
        const highlightedHtml = await highlightCodeHtml({ code, language: lang, theme: shikiTheme });
        return { highlightedHtml };
      }
      if (item.templateKey === 'bento-grid' && Array.isArray(item.props.cells)) {
        const cells = await Promise.all(
          item.props.cells.map(async (cell: any) => {
            if (cell?.kind === 'snippet' && typeof cell.code === 'string' && cell.code) {
              const highlightedHtml = await highlightCodeHtml({
                code: cell.code,
                language: cell.language || lang,
                theme: shikiTheme,
              });
              return { ...cell, highlightedHtml };
            }
            return cell;
          })
        );
        return { cells };
      }
      return {};
    })
  );

  slidesToRender.forEach((item, index) => {
    const slideNumber = index + 1;
    const Component = templates[item.templateKey];
    if (!Component) {
      throw new Error(`Unknown slide template: ${item.templateKey}`);
    }
    usedTemplates.add(item.templateKey);

    const isFirst = slideNumber === 1 || item.templateKey === 'slide1';
    const backgroundImage = isCustomBrandKit || theme.themePreset !== 'obsidian-bento'
      ? ''
      : resolveBackgroundAsset(item.props.backgroundImage, isFirst);

    const slideFooterAction =
      typeof item.props.footerAction === 'string' && item.props.footerAction.trim().length > 0
        ? item.props.footerAction
        : undefined;

    let footerActionProp: string | undefined;
    if (format === 'story') {
      footerActionProp = '';
    } else if (format === 'single') {
      footerActionProp = brandCtaFooter || 'Save Post 🔖';
    } else if (slideFooterAction !== undefined) {
      footerActionProp = slideFooterAction;
    } else if (brandCtaFooter && (brandCtaFooter !== 'Swipe →' || slideNumber < totalSlides)) {
      footerActionProp = brandCtaFooter;
    } else if (hasBrandObject) {
      footerActionProp = slideNumber < totalSlides ? 'Swipe →' : '';
    } else {
      footerActionProp = item.props.footerAction;
    }

    const element = (
      <Component
        {...item.props}
        {...highlightedPropsList[index]}
        slideNumber={slideNumber}
        totalSlides={totalSlides}
        language={item.props.language || theme.language}
        backgroundImage={backgroundImage}
        handle={brandHandle || item.props.handle || defaultHandle}
        {...(safeLogoDataUrl ? { logoDataUrl: safeLogoDataUrl } : {})}
        bgStyle={theme.bgStyle}
        themePreset={theme.themePreset}
        isCustomBrandKit={isCustomBrandKit}
        {...(footerActionProp !== undefined ? { footerAction: footerActionProp } : {})}
        qrCodeDataUri={item.props.qrCodeDataUri || (item.templateKey === 'slide5' ? qrCodeDataUri : undefined)}
        isTemplate={false}
      />
    );

    slideFragments.push(ReactDOMServer.renderToStaticMarkup(element));
    slideIds.push(`slide-${slideNumber}`);
  });

  const cssParts: string[] = [];
  const fontFaceCss = loadFontFaceCss(theme.fontPair);
  if (fontFaceCss) {
    cssParts.push(fontFaceCss);
  }
  // Base contrast fallbacks emitted before template CSS (via :where so template/variant/theme rules win)
  cssParts.push(`:where(body, .slide-inner) { color: var(--ink-primary, var(--color-neutral-bright, #F8FAFC)); }
:where(.slide-inner h1, .slide-inner h2, .slide-inner h3, .slide-inner p) { color: var(--ink-primary, var(--color-neutral-bright, #F8FAFC)); }
:where(.s2-card) { background: var(--surface-card, rgba(15, 23, 42, 0.86)); border: 1px solid var(--border-hairline, rgba(148, 163, 184, 0.22)); }
:where(.s5-resources) { background: var(--surface-card, rgba(15, 23, 42, 0.84)); border: 1px solid var(--border-hairline, rgba(148, 163, 184, 0.22)); }
:where(.s5-resource-url) { color: var(--color-tertiary, #38BDF8); }
:where(.code-block) { background-color: var(--surface-code, #0F172A); color: var(--ink-body, #E2E8F0); border: 1px solid var(--border-hairline, rgba(148, 163, 184, 0.24)); }
:where(.code-block pre, .code-block code) { color: var(--ink-body, #E2E8F0); background: transparent; }
:where(.slide-badge) { background: var(--badge-bg, rgba(15, 23, 42, 0.78)); border: 1px solid var(--badge-border, rgba(56, 189, 248, 0.45)); color: var(--badge-fg, var(--color-tertiary, #38BDF8)); }`);
  for (const tpl of usedTemplates) {
    const css = loadTemplateCss(tpl);
    if (css) cssParts.push(css);
  }
  const bentoCssPath = path.join(SRC_ROOT, 'templates', 'shared', 'obsidian-bento.css');
  if (fs.existsSync(bentoCssPath)) {
    cssParts.push(fs.readFileSync(bentoCssPath, 'utf8'));
  }
  cssParts.push(themeToCss(theme));
  const frameWidth = staticSpec?.width ?? 1080;
  const frameHeight = staticSpec?.height ?? 1350;
  cssParts.push(`.carousel-sheet { display: flex; flex-direction: column; gap: 0; background: ${theme.primary}; }`);

  if (format === 'carousel') {
    cssParts.push(`.carousel-sheet .slide-wrapper { width: ${frameWidth}px; height: ${frameHeight}px; min-width: ${frameWidth}px; min-height: ${frameHeight}px; transform: none !important; margin: 0 !important; border-radius: 0 !important; border: none !important; box-shadow: none !important; }
.carousel-sheet .slide-inner { width: ${frameWidth}px; height: ${frameHeight}px; min-width: ${frameWidth}px; min-height: ${frameHeight}px; box-sizing: border-box; }`);
  } else if (format === 'pdf') {
    cssParts.push(`@page { size: ${frameWidth}px ${frameHeight}px; margin: 0; }
.slide-wrapper { width: ${frameWidth}px; height: ${frameHeight}px; min-width: ${frameWidth}px; min-height: ${frameHeight}px; transform: none !important; margin: 0 !important; border-radius: 0 !important; border: none !important; box-shadow: none !important; page-break-after: always; break-after: page; }
.slide-inner { width: ${frameWidth}px; height: ${frameHeight}px; min-width: ${frameWidth}px; min-height: ${frameHeight}px; box-sizing: border-box; }
.slide-wrapper:last-child { page-break-after: auto; break-after: auto; }`);
  } else if (format === 'reel') {
    cssParts.push(`.reel-stage { width: 1080px; min-height: 1920px; background: ${theme.primary}; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 36px; padding: 60px 0; }
@keyframes slideInUp { from { opacity: 0; transform: translateY(32px); } to { opacity: 1; transform: translateY(0); } }
.slide-wrapper { animation: slideInUp 0.65s ease-out both; }`);
  } else if (isSingleFrame && staticSpec) {
    const stageClass = format === 'story' ? 'story-stage' : 'single-frame-stage';
    const extraInnerCss = format === 'story'
      ? ` padding-top: ${STORY_SAFE_ZONE_PX}px; padding-bottom: ${STORY_SAFE_ZONE_PX}px;`
      : '';
    cssParts.push(`.${stageClass} { width: ${staticSpec.width}px; height: ${staticSpec.height}px; overflow: hidden; background: ${theme.primary}; }
.${stageClass} .slide-wrapper { width: ${staticSpec.width}px; height: ${staticSpec.height}px; min-width: ${staticSpec.width}px; min-height: ${staticSpec.height}px; transform: none !important; margin: 0 !important; border-radius: 0 !important; border: none !important; box-shadow: none !important; }
.${stageClass} .slide-inner { width: ${staticSpec.width}px; height: ${staticSpec.height}px; min-width: ${staticSpec.width}px; min-height: ${staticSpec.height}px; box-sizing: border-box;${extraInnerCss} }`);
    if (format === 'story') {
      cssParts.push(`.story-stage .slide-footer { bottom: ${STORY_SAFE_ZONE_PX}px; }`);
    }
  }

  const wrapperClass = format === 'reel'
    ? 'reel-stage'
    : format === 'story'
      ? 'story-stage'
      : format === 'single'
        ? 'single-frame-stage'
        : 'carousel-sheet';
  const html = buildHtmlDocument(
    `<div class="${wrapperClass}">\n${slideFragments.join('\n')}\n</div>`,
    cssParts.join('\n')
  );

  if ((isSingleFrame || format === 'carousel' || format === 'pdf') && staticSpec) {
    return {
      html,
      slideCount: totalSlides,
      slideIds,
      theme,
      format,
      aspectRatio: staticSpec.aspectRatio,
      width: staticSpec.width,
      height: staticSpec.height,
    };
  }

  return {
    html,
    slideCount: totalSlides,
    slideIds,
    theme,
    format,
  };
}

function buildHtmlDocument(html: string, css: string) {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Slide</title>
  <style>
    ${css}
  </style>
</head>
<body style="margin: 0; padding: 0;">
  ${html}
</body>
</html>`;
}
