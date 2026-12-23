import React from 'react';
import ReactDOMServer from 'react-dom/server';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

import ModernSlide from '../templates/modern/Slide';
import Slide1 from '../templates/slide1/Slide1';
import Slide2 from '../templates/slide2/Slide2';
import Slide3 from '../templates/slide3/Slide3';
import Slide4 from '../templates/slide4/Slide4';
import Slide5 from '../templates/slide5/Slide5';
import DiagramSlide from '../templates/diagram/DiagramSlide';
import { resolveTheme, themeToCss, ThemeTokens } from '../themes';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SRC_ROOT = path.resolve(__dirname, '..');
const ASSETS_DIR = path.join(SRC_ROOT, 'assets');

const templates: Record<string, React.FC<any>> = {
  modern: ModernSlide,
  slide1: Slide1,
  slide2: Slide2,
  slide3: Slide3,
  slide4: Slide4,
  slide5: Slide5,
  diagram: DiagramSlide,
};

const TYPE_TO_TEMPLATE: Record<string, string> = {
  REPO_HERO: 'slide1',
  PAIN_CURE: 'slide2',
  CODE_DIFF: 'slide3',
  DEEP_DIVE_GRID: 'slide4',
  QUICKSTART_CTA: 'slide5',
  DIAGRAM: 'diagram',
  MODERN: 'modern',
};

const assetCache = new Map<string, string>();
const cssCache = new Map<string, string>();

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
  if (bg && (bg.startsWith('data:') || bg.startsWith('http://') || bg.startsWith('https://'))) {
    return bg;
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
  // Strip raw @tailwind directives so browser doesn't log CSS parse errors when not pre-processed
  const raw = fs.readFileSync(cssPath, 'utf8')
    .replace(/@tailwind\s+[^;]+;/g, '');
  cssCache.set(templateName, raw);
  return raw;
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
  handle?: string;
  theme?: Partial<ThemeTokens>;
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
}

export function renderCarouselHtml(payload: CarouselRenderRequest): CarouselRenderResult {
  const theme = resolveTheme(payload.pillar, payload.tone, payload.theme);

  // Normalize either polymorphic slides[] or legacy slide1..slide5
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

  const totalSlides = normalizedSlides.length;
  const usedTemplates = new Set<string>(['slide1']); // slide1 holds base SlideWrapper/layout CSS
  const slideFragments: string[] = [];
  const slideIds: string[] = [];

  const defaultHandle = payload.handle || (payload.slide1?.owner ? `@${payload.slide1.owner}` : '@golang_verse');

  normalizedSlides.forEach((item, index) => {
    const slideNumber = index + 1;
    const Component = templates[item.templateKey];
    if (!Component) {
      throw new Error(`Unknown slide template: ${item.templateKey}`);
    }
    usedTemplates.add(item.templateKey);

    const isFirst = slideNumber === 1 || item.templateKey === 'slide1';
    const backgroundImage = resolveBackgroundAsset(item.props.backgroundImage, isFirst);

    const element = (
      <Component
        {...item.props}
        slideNumber={slideNumber}
        totalSlides={totalSlides}
        language={item.props.language || theme.language}
        backgroundImage={backgroundImage}
        handle={item.props.handle || defaultHandle}
        isTemplate={false}
      />
    );

    slideFragments.push(ReactDOMServer.renderToStaticMarkup(element));
    slideIds.push(`slide-${slideNumber}`);
  });

  // Combine CSS: slide1 base styles first, then any additional template styles, then theme overrides
  const cssParts: string[] = [];
  for (const tpl of usedTemplates) {
    const css = loadTemplateCss(tpl);
    if (css) cssParts.push(css);
  }
  cssParts.push(themeToCss(theme));
  cssParts.push(`.carousel-sheet { display: flex; flex-direction: column; gap: 0; background: ${theme.primary}; }`);

  const html = buildHtmlDocument(
    `<div class="carousel-sheet">\n${slideFragments.join('\n')}\n</div>`,
    cssParts.join('\n')
  );

  return {
    html,
    slideCount: totalSlides,
    slideIds,
    theme,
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
