import type {
  BentoGridSlideBlock,
  CarouselData,
  CodeDiffSlideBlock,
  DeepDiveGridSlideBlock,
  DiagramEdge,
  DiagramNode,
  DiagramSlideBlock,
  HookStatSlideBlock,
  PainCureSlideBlock,
  QuickstartCtaSlideBlock,
  RepoHeroSlideBlock,
  Slide1Data,
  Slide2Data,
  Slide3Data,
  Slide4Data,
  Slide5Data,
  SlideBlock,
  SlideBlockType,
  StepCodeSlideBlock,
  VsTableSlideBlock,
} from '../types/carousel.ts';

export const STEP_CODE_MIN_STEP = 1;
export const STEP_CODE_MAX_STEP = 10;
export const STEP_CODE_MAX_INSTRUCTION_CHARS = 220;
export const VS_TABLE_MIN_ROWS = 1;
export const VS_TABLE_MAX_ROWS = 6;
export const HOOK_STAT_MAX_VALUE_CHARS = 140;
export const BENTO_GRID_MIN_CELLS = 2;
export const BENTO_GRID_MAX_CELLS = 3;

export const SLIDE_BLOCK_TYPES: readonly SlideBlockType[] = [
  'REPO_HERO',
  'PAIN_CURE',
  'CODE_DIFF',
  'DEEP_DIVE_GRID',
  'BENTO_GRID',
  'DIAGRAM',
  'QUICKSTART_CTA',
  'STEP_CODE',
  'VS_TABLE',
  'HOOK_STAT',
];

const SLIDE_BLOCK_TYPE_SET = new Set<string>(SLIDE_BLOCK_TYPES);

export interface SlideBlockMeta {
  type: SlideBlockType;
  label: string;
  shortLabel: string;
  badgeText: string;
  badgeClass: string;
  description: string;
}

export const SLIDE_BLOCK_META: Record<SlideBlockType, SlideBlockMeta> = {
  REPO_HERO: {
    type: 'REPO_HERO',
    label: 'Repo Hero',
    shortLabel: 'Hero',
    badgeText: 'OPEN SOURCE',
    badgeClass: 'badge-go',
    description: 'Repository pill header, title, stars, metrics, language bar, and contributors.',
  },
  PAIN_CURE: {
    type: 'PAIN_CURE',
    label: 'Problem & Cure',
    shortLabel: 'Pain',
    badgeText: 'THE PROBLEM & THE SOLUTION',
    badgeClass: 'badge-go',
    description: 'Contrasts the pain point against the solution with key checkpoints.',
  },
  CODE_DIFF: {
    type: 'CODE_DIFF',
    label: 'Code Diff',
    shortLabel: 'Code',
    badgeText: 'SIMPLICITY',
    badgeClass: 'badge-go',
    description: 'Before and after code blocks with a concise developer takeaway.',
  },
  DEEP_DIVE_GRID: {
    type: 'DEEP_DIVE_GRID',
    label: 'Deep Dive Grid',
    shortLabel: 'Grid',
    badgeText: 'INTEGRATION',
    badgeClass: 'badge-go',
    description: 'Structured grid of architectural highlights and feature cards.',
  },
  BENTO_GRID: {
    type: 'BENTO_GRID',
    label: 'Bento Reference Grid',
    shortLabel: 'Bento',
    badgeText: 'CHEAT SHEET',
    badgeClass: 'badge-go',
    description: '2–3 asymmetric cells mixing stat, short checklist, and <=10-line code snippet.',
  },
  DIAGRAM: {
    type: 'DIAGRAM',
    label: 'Architecture Diagram',
    shortLabel: 'Diagram',
    badgeText: 'ARCHITECTURE',
    badgeClass: 'badge-ai',
    description: 'Inline SVG node-and-edge flow diagram with caption.',
  },
  QUICKSTART_CTA: {
    type: 'QUICKSTART_CTA',
    label: 'Quickstart & CTA',
    shortLabel: 'CTA',
    badgeText: 'GET STARTED',
    badgeClass: 'badge-ai',
    description: 'Install command, minimal snippet, resource links, and save call-to-action.',
  },
  STEP_CODE: {
    type: 'STEP_CODE',
    label: 'Step + Code',
    shortLabel: 'Step',
    badgeText: 'STEP',
    badgeClass: 'badge-go',
    description: 'Numbered tutorial step (1–10) with one focused code snippet and optional tip.',
  },
  VS_TABLE: {
    type: 'VS_TABLE',
    label: 'VS Comparison Table',
    shortLabel: 'VS',
    badgeText: 'COMPARISON',
    badgeClass: 'badge-go',
    description: 'Side-by-side A vs B table (1–6 rows) with optional winner badges and verdict.',
  },
  HOOK_STAT: {
    type: 'HOOK_STAT',
    label: 'Hook Stat / Quote',
    shortLabel: 'Hook',
    badgeText: 'KEY STAT',
    badgeClass: 'badge-ai',
    description: 'High-impact cover metric or quote callout (up to 140 characters).',
  },
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const isOptionalNullableString = (value: unknown): boolean =>
  value === undefined || value === null || typeof value === 'string';

const isOptionalNullableNumber = (value: unknown): boolean =>
  value === undefined || value === null || (typeof value === 'number' && Number.isFinite(value));

const isOptionalNullableStringArray = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  (Array.isArray(value) && value.every((item) => typeof item === 'string'));

const isOptionalNullableObjectArray = (
  value: unknown,
  check: (item: Record<string, unknown>) => boolean,
): boolean =>
  value === undefined ||
  value === null ||
  (Array.isArray(value) && value.every((item) => isPlainObject(item) && check(item)));

export const isValidDiagramNode = (item: Record<string, unknown>): boolean =>
  typeof item.id === 'string' &&
  item.id.trim().length > 0 &&
  typeof item.label === 'string' &&
  isOptionalNullableString(item.sublabel) &&
  isOptionalNullableString(item.kind) &&
  (item.role === undefined ||
    item.role === null ||
    item.role === 'db' ||
    item.role === 'cache' ||
    item.role === 'queue' ||
    item.role === 'api' ||
    item.role === 'client') &&
  isOptionalNullableNumber(item.layer);

export const isValidBentoCell = (item: Record<string, unknown>): boolean =>
  (item.kind === 'stat' || item.kind === 'checklist' || item.kind === 'snippet') &&
  isOptionalNullableString(item.label) &&
  isOptionalNullableString(item.title) &&
  isOptionalNullableString(item.value) &&
  isOptionalNullableString(item.detail) &&
  isOptionalNullableStringArray(item.items) &&
  isOptionalNullableString(item.code) &&
  isOptionalNullableString(item.language) &&
  isOptionalNullableString(item.fileName) &&
  (item.showLineNumbers === undefined || item.showLineNumbers === null || typeof item.showLineNumbers === 'boolean');

export const isValidDiagramEdge = (item: Record<string, unknown>): boolean =>
  typeof item.from === 'string' &&
  item.from.trim().length > 0 &&
  typeof item.to === 'string' &&
  item.to.trim().length > 0 &&
  isOptionalNullableString(item.label);

export const isValidComparisonRow = (item: Record<string, unknown>): boolean =>
  isOptionalNullableString(item.criterion) &&
  isOptionalNullableString(item.optionA) &&
  isOptionalNullableString(item.optionB) &&
  (item.winner === undefined ||
    item.winner === null ||
    item.winner === 'A' ||
    item.winner === 'B' ||
    item.winner === 'TIE');

export const isValidSlideBlock = (raw: unknown): raw is SlideBlock => {
  if (!isPlainObject(raw)) return false;
  if (typeof raw.type !== 'string' || !SLIDE_BLOCK_TYPE_SET.has(raw.type)) return false;
  if (!isOptionalNullableString(raw.id)) return false;
  if (!isOptionalNullableString(raw.backgroundImage)) return false;

  switch (raw.type as SlideBlockType) {
    case 'REPO_HERO':
      return (
        isOptionalNullableString(raw.owner) &&
        isOptionalNullableString(raw.repo) &&
        isOptionalNullableString(raw.stars) &&
        isOptionalNullableString(raw.bigTitle) &&
        isOptionalNullableString(raw.highlightedText) &&
        isOptionalNullableString(raw.description) &&
        isOptionalNullableString(raw.about) &&
        isOptionalNullableString(raw.license) &&
        isOptionalNullableString(raw.activity) &&
        isOptionalNullableString(raw.latestRelease) &&
        isOptionalNullableNumber(raw.watchers) &&
        isOptionalNullableNumber(raw.forks) &&
        isOptionalNullableNumber(raw.contributorsCount) &&
        isOptionalNullableNumber(raw.langGoPct) &&
        isOptionalNullableNumber(raw.langOtherPct) &&
        isOptionalNullableStringArray(raw.tags) &&
        isOptionalNullableStringArray(raw.contributorAvatars)
      );
    case 'PAIN_CURE':
      return (
        isOptionalNullableString(raw.headline) &&
        isOptionalNullableString(raw.pain) &&
        isOptionalNullableString(raw.cure) &&
        isOptionalNullableStringArray(raw.features)
      );
    case 'CODE_DIFF':
      return (
        isOptionalNullableString(raw.headline) &&
        isOptionalNullableString(raw.beforeCode) &&
        isOptionalNullableString(raw.afterCode) &&
        isOptionalNullableString(raw.takeaway) &&
        isOptionalNullableString(raw.language)
      );
    case 'DEEP_DIVE_GRID':
      return (
        isOptionalNullableString(raw.headline) &&
        isOptionalNullableObjectArray(
          raw.points,
          (pt) => isOptionalNullableString(pt.title) && isOptionalNullableString(pt.desc),
        )
      );
    case 'DIAGRAM':
      return (
        isOptionalNullableString(raw.headline) &&
        isOptionalNullableObjectArray(raw.nodes, isValidDiagramNode) &&
        isOptionalNullableObjectArray(raw.edges, isValidDiagramEdge) &&
        isOptionalNullableString(raw.caption) &&
        (raw.direction === undefined || raw.direction === null || raw.direction === 'LR' || raw.direction === 'TB')
      );
    case 'BENTO_GRID':
      return (
        isOptionalNullableString(raw.headline) &&
        isOptionalNullableString(raw.caption) &&
        (raw.cells === undefined ||
          raw.cells === null ||
          (Array.isArray(raw.cells) &&
            raw.cells.length >= BENTO_GRID_MIN_CELLS &&
            raw.cells.length <= BENTO_GRID_MAX_CELLS &&
            raw.cells.every((cell) => isPlainObject(cell) && isValidBentoCell(cell))))
      );
    case 'QUICKSTART_CTA':
      return (
        isOptionalNullableString(raw.headline) &&
        isOptionalNullableString(raw.quickstart) &&
        isOptionalNullableString(raw.minimalSetup) &&
        isOptionalNullableString(raw.language) &&
        isOptionalNullableObjectArray(
          raw.resources,
          (res) => isOptionalNullableString(res.label) && isOptionalNullableString(res.url),
        ) &&
        isOptionalNullableObjectArray(
          raw.ctas,
          (cta) => isOptionalNullableString(cta.icon) && isOptionalNullableString(cta.text),
        )
      );
    case 'STEP_CODE':
      return (
        (raw.stepNumber === undefined ||
          raw.stepNumber === null ||
          (typeof raw.stepNumber === 'number' &&
            Number.isInteger(raw.stepNumber) &&
            raw.stepNumber >= STEP_CODE_MIN_STEP &&
            raw.stepNumber <= STEP_CODE_MAX_STEP)) &&
        isOptionalNullableString(raw.headline) &&
        isOptionalNullableString(raw.instruction) &&
        isOptionalNullableString(raw.code) &&
        isOptionalNullableString(raw.language) &&
        isOptionalNullableString(raw.note)
      );
    case 'VS_TABLE':
      return (
        isOptionalNullableString(raw.headline) &&
        isOptionalNullableString(raw.optionALabel) &&
        isOptionalNullableString(raw.optionBLabel) &&
        isOptionalNullableString(raw.verdict) &&
        (raw.rows === undefined ||
          raw.rows === null ||
          (Array.isArray(raw.rows) &&
            raw.rows.length >= VS_TABLE_MIN_ROWS &&
            raw.rows.length <= VS_TABLE_MAX_ROWS &&
            raw.rows.every((row) => isPlainObject(row) && isValidComparisonRow(row))))
      );
    case 'HOOK_STAT':
      return (
        (raw.variant === undefined ||
          raw.variant === null ||
          raw.variant === 'stat' ||
          raw.variant === 'quote') &&
        isOptionalNullableString(raw.kicker) &&
        isOptionalNullableString(raw.value) &&
        (typeof raw.value !== 'string' || raw.value.length <= HOOK_STAT_MAX_VALUE_CHARS) &&
        isOptionalNullableString(raw.headline) &&
        isOptionalNullableString(raw.attribution)
      );
  }
};

export const isValidSlideBlockArray = (raw: unknown): raw is SlideBlock[] =>
  Array.isArray(raw) && raw.length > 0 && raw.every(isValidSlideBlock);

export const hasVariableSlides = (data: CarouselData | null | undefined): boolean =>
  Boolean(data && isValidSlideBlockArray(data.slides));

const LEGACY_SLIDE_MAPPING: ReadonlyArray<{
  key: 'slide1' | 'slide2' | 'slide3' | 'slide4' | 'slide5';
  type: SlideBlockType;
}> = [
  { key: 'slide1', type: 'REPO_HERO' },
  { key: 'slide2', type: 'PAIN_CURE' },
  { key: 'slide3', type: 'CODE_DIFF' },
  { key: 'slide4', type: 'DEEP_DIVE_GRID' },
  { key: 'slide5', type: 'QUICKSTART_CTA' },
];

/**
 * Losslessly adapts a legacy `slide1`–`slide5` carousel object into typed `SlideBlock[]`,
 * preserving every field (including unknown extra properties).
 */
export const legacyCarouselToSlideBlocks = (data: CarouselData | null | undefined): SlideBlock[] => {
  if (!isPlainObject(data)) return [];
  const blocks: SlideBlock[] = [];
  for (const { key, type } of LEGACY_SLIDE_MAPPING) {
    const rawSlide = data[key];
    if (isPlainObject(rawSlide)) {
      blocks.push({
        ...(rawSlide as Record<string, unknown>),
        type,
      } as SlideBlock);
    }
  }
  return blocks;
};

/**
 * Returns the active deck's `SlideBlock[]` list: prefers explicit non-empty `slides[]`,
 * otherwise adapts legacy `slide1`–`slide5`.
 */
export const resolveDeckSlides = (data: CarouselData | null | undefined): SlideBlock[] => {
  if (hasVariableSlides(data)) {
    return data!.slides as SlideBlock[];
  }
  return legacyCarouselToSlideBlocks(data);
};

const stripBlockType = <T extends Record<string, unknown>>(block: SlideBlock): T => {
  const { type: _omit, ...rest } = block as SlideBlock & Record<string, unknown>;
  void _omit;
  return { ...rest } as T;
};

const isCanonicalFiveSlideSequence = (blocks: readonly SlideBlock[]): boolean =>
  blocks.length === LEGACY_SLIDE_MAPPING.length &&
  LEGACY_SLIDE_MAPPING.every(({ type }, idx) => blocks[idx]?.type === type);

/**
 * Serializes `SlideBlock[]` back into `CarouselData`.
 * - Preserves `slide1`–`slide5` for legacy 5-slide consumers without `type` discriminators.
 * - Retains `slides[]` whenever the deck is non-canonical (length !== 5, includes `DIAGRAM`, or reordered).
 */
export const slideBlocksToLegacyCarousel = (
  blocks: readonly SlideBlock[],
  base?: CarouselData,
): CarouselData => {
  const next: CarouselData = {
    ...(isPlainObject(base) ? (base as CarouselData) : {}),
  };

  delete next.slide1;
  delete next.slide2;
  delete next.slide3;
  delete next.slide4;
  delete next.slide5;
  delete next.slides;

  for (const { key, type } of LEGACY_SLIDE_MAPPING) {
    const match = blocks.find((block) => block.type === type);
    if (!match) continue;
    const payload = stripBlockType(match);
    switch (key) {
      case 'slide1':
        next.slide1 = payload as Slide1Data;
        break;
      case 'slide2':
        next.slide2 = payload as Slide2Data;
        break;
      case 'slide3':
        next.slide3 = payload as Slide3Data;
        break;
      case 'slide4':
        next.slide4 = payload as Slide4Data;
        break;
      case 'slide5':
        next.slide5 = payload as Slide5Data;
        break;
    }
  }

  if (!isCanonicalFiveSlideSequence(blocks)) {
    next.slides = blocks.map((block) => ({ ...block }));
  }

  return next;
};

export const createDefaultSlideBlock = (type: SlideBlockType): SlideBlock => {
  switch (type) {
    case 'REPO_HERO':
      return {
        type: 'REPO_HERO',
        owner: 'owner',
        repo: 'project',
        stars: '1.2k',
        bigTitle: 'Project Title',
        highlightedText: 'Go (golang)',
        description: 'Fast, composable toolkit built in Go (golang).',
        about: 'Built for production workflows with minimal dependencies.',
        tags: ['go', 'cli', 'open-source'],
        license: 'MIT',
        activity: 'Active',
        watchers: 42,
        forks: 120,
        latestRelease: 'v1.0.0',
        contributorsCount: 12,
        langGoPct: 92,
        langOtherPct: 8,
      } satisfies RepoHeroSlideBlock;
    case 'PAIN_CURE':
      return {
        type: 'PAIN_CURE',
        headline: 'Why Teams Switch',
        pain: 'Manual glue scripts drift across environments and break silently.',
        cure: 'One typed pipeline enforces schema, retries, and clean observability.',
        features: ['Zero-config defaults', 'Strict validation', 'Deterministic output'],
      } satisfies PainCureSlideBlock;
    case 'CODE_DIFF':
      return {
        type: 'CODE_DIFF',
        headline: 'Before vs After',
        beforeCode: '// Manual parsing and retry loop\nif err := runLegacy(); err != nil {\n  retry()\n}',
        afterCode: '// Typed pipeline with built-in retries\nresult, err := pipeline.Execute(ctx, input)',
        takeaway: 'Cuts boilerplate in half while keeping failure paths explicit.',
        language: 'go',
      } satisfies CodeDiffSlideBlock;
    case 'DEEP_DIVE_GRID':
      return {
        type: 'DEEP_DIVE_GRID',
        headline: 'Core Capabilities',
        points: [
          { title: 'Composable', desc: 'Mix and match typed blocks without rewriting templates.' },
          { title: 'Fast', desc: 'Zero external runtime calls during preview rendering.' },
          { title: 'Reliable', desc: 'Deterministic exports free of editor chrome.' },
          { title: 'Extensible', desc: 'Preserves legacy 5-slide JSON automatically.' },
        ],
      } satisfies DeepDiveGridSlideBlock;
    case 'BENTO_GRID':
      return {
        type: 'BENTO_GRID',
        headline: 'Production Cheat Sheet',
        cells: [
          {
            kind: 'stat',
            label: 'LATENCY WIN',
            value: '3.4×',
            title: 'Lower p99 tail latency',
            detail: 'Measured with bounded connection pools under burst traffic.',
          },
          {
            kind: 'checklist',
            label: 'CHECKLIST',
            title: 'Before Shipping',
            items: [
              'Set explicit read/write timeouts',
              'Bound max idle connections',
              'Emit structured error codes',
            ],
          },
          {
            kind: 'snippet',
            label: 'SNIPPET',
            title: 'Safe Client Defaults',
            language: 'go',
            fileName: 'client.go',
            showLineNumbers: true,
            code: 'client := &http.Client{\n  Timeout: 5 * time.Second, // [!code focus]\n}',
          },
        ],
        caption: 'Save this slide as a pre-deploy checklist.',
      } satisfies BentoGridSlideBlock;
    case 'DIAGRAM':
      return {
        type: 'DIAGRAM',
        headline: 'System Request Flow',
        nodes: [
          { id: 'client', label: 'Studio UI', sublabel: 'React 19', kind: 'client' },
          { id: 'api', label: 'insta-api', sublabel: 'Spring Boot', kind: 'service' },
          { id: 'db', label: 'Postgres', sublabel: 'Jobs & drafts', kind: 'db' },
        ] satisfies DiagramNode[],
        edges: [
          { from: 'client', to: 'api', label: 'JSON' },
          { from: 'api', to: 'db', label: 'persist' },
        ] satisfies DiagramEdge[],
        caption: 'Typed SlideBlock payloads move cleanly from editor to storage and export.',
      } satisfies DiagramSlideBlock;
    case 'QUICKSTART_CTA':
      return {
        type: 'QUICKSTART_CTA',
        headline: 'Get Started in Seconds.',
        quickstart: 'go get github.com/owner/project@latest',
        minimalSetup: 'package main\n\nfunc main() {\n  // Start building\n}',
        language: 'go',
        resources: [{ label: 'Docs', url: 'github.com/owner/project' }],
        ctas: [{ icon: '💾', text: 'Save this post for later' }],
      } satisfies QuickstartCtaSlideBlock;
    case 'STEP_CODE':
      return {
        type: 'STEP_CODE',
        stepNumber: 1,
        headline: 'Configure Timeout',
        instruction: 'Always bound outbound HTTP calls with an explicit client timeout.',
        code: 'client := &http.Client{\n  Timeout: 5 * time.Second,\n}',
        language: 'go',
        note: 'The default http.Client waits forever.',
      } satisfies StepCodeSlideBlock;
    case 'VS_TABLE':
      return {
        type: 'VS_TABLE',
        headline: 'REST vs gRPC',
        optionALabel: 'REST',
        optionBLabel: 'gRPC',
        rows: [
          { criterion: 'Payload', optionA: 'JSON text', optionB: 'Protobuf', winner: 'B' },
          { criterion: 'Browser', optionA: 'Native', optionB: 'Needs proxy', winner: 'A' },
          { criterion: 'Streaming', optionA: 'SSE / WS', optionB: 'Bidirectional', winner: 'B' },
        ],
        verdict: 'Use gRPC internally and REST for public APIs.',
      } satisfies VsTableSlideBlock;
    case 'HOOK_STAT':
      return {
        type: 'HOOK_STAT',
        variant: 'stat',
        kicker: 'BENCHMARK',
        value: '10×',
        headline: 'Faster payload serialization with binary framing.',
        attribution: 'Go HTTP/2 vs JSON load test',
      } satisfies HookStatSlideBlock;
  }
};

export const updateSlideBlockAt = (
  data: CarouselData | null | undefined,
  index: number,
  nextBlock: SlideBlock,
): CarouselData => {
  const base: CarouselData = isPlainObject(data) ? { ...(data as CarouselData) } : {};

  if (hasVariableSlides(base)) {
    const nextSlides = [...(base.slides as SlideBlock[])];
    nextSlides[index] = nextBlock;
    return { ...base, slides: nextSlides };
  }

  const slot = LEGACY_SLIDE_MAPPING[index];
  if (!slot) {
    const fallbackSlides = legacyCarouselToSlideBlocks(base);
    fallbackSlides[index] = nextBlock;
    return { ...base, slides: fallbackSlides };
  }

  const payload = stripBlockType(nextBlock);
  return {
    ...base,
    [slot.key]: payload,
  };
};

export const updateDiagramNodeList = (
  block: DiagramSlideBlock,
  updater: (nodes: DiagramNode[]) => DiagramNode[],
): DiagramSlideBlock => ({
  ...block,
  nodes: updater(Array.isArray(block.nodes) ? [...block.nodes] : []),
});

export const updateDiagramEdgeList = (
  block: DiagramSlideBlock,
  updater: (edges: DiagramEdge[]) => DiagramEdge[],
): DiagramSlideBlock => ({
  ...block,
  edges: updater(Array.isArray(block.edges) ? [...block.edges] : []),
});

export const deepCloneSlideBlock = (block: SlideBlock): SlideBlock =>
  JSON.parse(JSON.stringify(block)) as SlideBlock;

const withVariableSlides = (
  base: CarouselData | null | undefined,
  slides: SlideBlock[],
): CarouselData => {
  const next: CarouselData = isPlainObject(base) ? { ...(base as CarouselData) } : {};
  delete next.slide1;
  delete next.slide2;
  delete next.slide3;
  delete next.slide4;
  delete next.slide5;
  return { ...next, slides };
};

const generateSlideBlockCopyId = (): string => {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return `slide_${globalThis.crypto.randomUUID()}`;
  }
  return `slide_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
};

export interface DeckMutationResult {
  data: CarouselData;
  nextIndex: number;
}

export const appendSlideBlock = (
  data: CarouselData | null | undefined,
  type: SlideBlockType,
): DeckMutationResult => {
  const current = resolveDeckSlides(data).map(deepCloneSlideBlock);
  const nextBlock = createDefaultSlideBlock(type);
  const nextSlides = [...current, nextBlock];
  return {
    data: withVariableSlides(data, nextSlides),
    nextIndex: nextSlides.length - 1,
  };
};

export const duplicateSlideBlockAt = (
  data: CarouselData | null | undefined,
  index: number,
  options: { idFactory?: () => string } = {},
): DeckMutationResult => {
  const current = resolveDeckSlides(data).map(deepCloneSlideBlock);
  if (current.length === 0) {
    throw new Error('Cannot duplicate from an empty deck.');
  }
  const safeIndex = Math.min(Math.max(0, index), current.length - 1);
  const existingIds = new Set(
    current.map((slide) => slide.id).filter((val): val is string => typeof val === 'string' && val.length > 0),
  );
  const cloned = deepCloneSlideBlock(current[safeIndex]);
  const makeId = options.idFactory ?? generateSlideBlockCopyId;
  let nextId = makeId();
  let suffix = 1;
  while (existingIds.has(nextId)) {
    nextId = `${makeId()}_${suffix++}`;
  }
  cloned.id = nextId;
  const nextSlides = [
    ...current.slice(0, safeIndex + 1),
    cloned,
    ...current.slice(safeIndex + 1),
  ];
  return {
    data: withVariableSlides(data, nextSlides),
    nextIndex: safeIndex + 1,
  };
};

export const deleteSlideBlockAt = (
  data: CarouselData | null | undefined,
  index: number,
): DeckMutationResult => {
  const current = resolveDeckSlides(data).map(deepCloneSlideBlock);
  if (current.length <= 1) {
    throw new Error('At least one slide must remain in the deck.');
  }
  const safeIndex = Math.min(Math.max(0, index), current.length - 1);
  const nextSlides = current.filter((_, idx) => idx !== safeIndex);
  return {
    data: withVariableSlides(data, nextSlides),
    nextIndex: Math.min(safeIndex, nextSlides.length - 1),
  };
};

export const moveSlideBlock = (
  data: CarouselData | null | undefined,
  fromIndex: number,
  toIndex: number,
): DeckMutationResult => {
  const current = resolveDeckSlides(data).map(deepCloneSlideBlock);
  if (current.length <= 1) {
    return { data: withVariableSlides(data, current), nextIndex: 0 };
  }
  if (fromIndex < 0 || fromIndex >= current.length) {
    return { data: isPlainObject(data) ? { ...data } : { slides: current }, nextIndex: 0 };
  }
  const clampedTo = Math.min(Math.max(0, toIndex), current.length - 1);
  if (fromIndex === clampedTo) {
    return { data: isPlainObject(data) ? { ...data } : { slides: current }, nextIndex: fromIndex };
  }
  const [moved] = current.splice(fromIndex, 1);
  current.splice(clampedTo, 0, moved);
  return {
    data: withVariableSlides(data, current),
    nextIndex: clampedTo,
  };
};

export const isDirectUploadSlideCountAllowed = (
  totalSlides: number,
  maxSlides = 10,
): boolean => Number.isFinite(totalSlides) && totalSlides > 0 && totalSlides <= maxSlides;

export const SAMPLE_VARIABLE_DECK_6_SLIDES: CarouselData = {
  topic: 'Event-Driven Go Worker Architecture',
  caption: 'How a 6-slide variable deck renders every SlideBlock including an inline SVG DIAGRAM.',
  hashtags: ['golang', 'architecture', 'backend', 'devtools'],
  slides: [
    {
      type: 'REPO_HERO',
      owner: 'golang-verse',
      repo: 'river-flow',
      stars: '8.4k',
      bigTitle: 'RiverFlow',
      highlightedText: 'Go (golang)',
      description: 'Typed async job queues and pipelines built in Go (golang).',
      about: 'Transactional job enqueueing directly on Postgres with inline observability.',
      tags: ['go', 'postgres', 'workers', 'queues'],
      license: 'Apache-2.0',
      activity: 'Updated today',
      watchers: 210,
      forks: 480,
      latestRelease: 'v2.3.0',
      contributorsCount: 38,
      langGoPct: 94.5,
      langOtherPct: 5.5,
    },
    {
      type: 'PAIN_CURE',
      headline: 'Dual Writes Lose Jobs Silently',
      pain: 'Committing to Postgres then pushing to Redis risks phantom jobs or dropped events whenever a network blip hits.',
      cure: 'Enqueue jobs inside the same ACID database transaction as your domain writes.',
      features: [
        'Atomic commit or rollback with your data',
        'No extra broker cluster to operate',
        'Typed job structs validated at compile time',
      ],
    },
    {
      type: 'CODE_DIFF',
      headline: 'Transactional Enqueue in 4 Lines',
      beforeCode: 'tx.Commit(ctx)\n// Crash here = job lost forever\nredis.LPush(ctx, "emails", payload)',
      afterCode: 'tx, _ := pool.Begin(ctx)\nclient.InsertTx(ctx, tx, EmailArgs{ID: 42}, nil)\ntx.Commit(ctx)',
      takeaway: 'Job visibility matches the exact database transaction lifecycle.',
      language: 'go',
    },
    {
      type: 'DEEP_DIVE_GRID',
      headline: 'Production-Ready Primitives',
      points: [
        { title: 'Unique Jobs', desc: 'Deduplicate bursts by args, queue, or time window.' },
        { title: 'Periodic Cron', desc: 'Leader-elected schedules stored right beside app state.' },
        { title: 'Backoff & DLQ', desc: 'Jittered exponential retries with inspectable errors.' },
        { title: 'Graceful Drain', desc: 'Context cancellation waits for in-flight handlers.' },
      ],
    },
    {
      type: 'DIAGRAM',
      headline: 'End-to-End Job Pipeline',
      nodes: [
        { id: 'api', label: 'HTTP API', sublabel: 'InsertTx()', kind: 'client' },
        { id: 'pg', label: 'Postgres', sublabel: 'ACID Queue', kind: 'db' },
        { id: 'worker', label: 'Worker Pool', sublabel: 'LISTEN / NOTIFY', kind: 'service' },
        { id: 'out', label: 'Webhook / Mail', sublabel: 'Idempotent', kind: 'queue' },
      ],
      edges: [
        { from: 'api', to: 'pg', label: 'TX' },
        { from: 'pg', to: 'worker', label: 'notify' },
        { from: 'worker', to: 'out', label: 'dispatch' },
      ],
      caption: 'LISTEN/NOTIFY wakes Go workers immediately after commit without busy-polling.',
    },
    {
      type: 'QUICKSTART_CTA',
      headline: 'Ship Reliable Queues Today.',
      quickstart: 'go get github.com/golang-verse/river-flow@latest',
      minimalSetup: 'worker := riverflow.NewClient(driver, &riverflow.Config{\n  Queues: map[string]int{"default": 10},\n})\nworker.Start(ctx)',
      language: 'go',
      resources: [
        { label: 'GitHub', url: 'github.com/golang-verse/river-flow' },
        { label: 'Architecture Guide', url: 'riverflow.dev/docs' },
      ],
      ctas: [
        { icon: '💾', text: 'Save this architecture blueprint' },
        { icon: '🔁', text: 'Share with a backend engineer' },
      ],
    },
  ],
};
