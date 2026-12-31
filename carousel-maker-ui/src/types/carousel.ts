import type { AspectRatio } from '../utils/slideHelpers';
import type { BrandKitTokens } from '../utils/brandKitStore';

export interface Slide1Data {
  owner?: string;
  repo?: string;
  stars?: string;
  bigTitle?: string;
  highlightedText?: string;
  description?: string;
  about?: string;
  tags?: string[];
  license?: string;
  activity?: string;
  watchers?: number;
  forks?: number;
  latestRelease?: string;
  contributorsCount?: number;
  contributorAvatars?: string[];
  langGoPct?: number;
  langOtherPct?: number;
  backgroundImage?: string;
}

export interface Slide2Data {
  headline?: string;
  pain?: string;
  cure?: string;
  features?: string[];
  backgroundImage?: string;
}

export interface Slide3Data {
  headline?: string;
  beforeCode?: string;
  afterCode?: string;
  takeaway?: string;
  language?: string;
  backgroundImage?: string;
}

export interface Slide4Point {
  title: string;
  desc: string;
}

export interface Slide4Data {
  headline?: string;
  points?: Slide4Point[];
  backgroundImage?: string;
}

export type DiagramRole = 'db' | 'cache' | 'queue' | 'api' | 'client';
export type DiagramDirection = 'LR' | 'TB';

export interface DiagramNode {
  id: string;
  label: string;
  sublabel?: string;
  kind?: string;
  role?: DiagramRole;
  layer?: number;
}

export interface DiagramEdge {
  from: string;
  to: string;
  label?: string;
}

export interface DiagramSlideData {
  headline?: string;
  nodes?: DiagramNode[];
  edges?: DiagramEdge[];
  caption?: string;
  direction?: DiagramDirection;
  backgroundImage?: string;
}

export interface Slide5Resource {
  label: string;
  url: string;
}

export interface Slide5Cta {
  icon: string;
  text: string;
}

export interface Slide5Data {
  headline?: string;
  quickstart?: string;
  minimalSetup?: string;
  language?: string;
  resources?: Slide5Resource[];
  ctas?: Slide5Cta[];
  backgroundImage?: string;
}

export interface RepoHeroSlideBlock extends Slide1Data {
  id?: string;
  type: 'REPO_HERO';
}

export interface PainCureSlideBlock extends Slide2Data {
  id?: string;
  type: 'PAIN_CURE';
}

export interface CodeDiffSlideBlock extends Slide3Data {
  id?: string;
  type: 'CODE_DIFF';
}

export interface DeepDiveGridSlideBlock extends Slide4Data {
  id?: string;
  type: 'DEEP_DIVE_GRID';
}

export interface DiagramSlideBlock extends DiagramSlideData {
  id?: string;
  type: 'DIAGRAM';
}

export interface QuickstartCtaSlideBlock extends Slide5Data {
  id?: string;
  type: 'QUICKSTART_CTA';
}

export interface StepCodeSlideData {
  stepNumber?: number;
  headline?: string;
  instruction?: string;
  code?: string;
  language?: string;
  note?: string;
  backgroundImage?: string;
}

export interface StepCodeSlideBlock extends StepCodeSlideData {
  id?: string;
  type: 'STEP_CODE';
}

export type ComparisonWinner = 'A' | 'B' | 'TIE' | null;

export interface ComparisonRow {
  criterion?: string;
  optionA?: string;
  optionB?: string;
  winner?: ComparisonWinner;
}

export interface VsTableSlideData {
  headline?: string;
  optionALabel?: string;
  optionBLabel?: string;
  rows?: ComparisonRow[];
  verdict?: string;
  backgroundImage?: string;
}

export interface VsTableSlideBlock extends VsTableSlideData {
  id?: string;
  type: 'VS_TABLE';
}

export type HookStatVariant = 'stat' | 'quote';

export interface HookStatSlideData {
  variant?: HookStatVariant;
  kicker?: string;
  value?: string;
  headline?: string;
  attribution?: string;
  backgroundImage?: string;
}

export interface HookStatSlideBlock extends HookStatSlideData {
  id?: string;
  type: 'HOOK_STAT';
}

export type BentoCellKind = 'stat' | 'checklist' | 'snippet';

export interface BentoCell {
  kind: BentoCellKind;
  label?: string;
  title?: string;
  value?: string;
  detail?: string;
  items?: string[];
  code?: string;
  language?: string;
  fileName?: string;
  showLineNumbers?: boolean;
}

export interface BentoGridSlideData {
  headline?: string;
  cells?: BentoCell[];
  caption?: string;
  backgroundImage?: string;
}

export interface BentoGridSlideBlock extends BentoGridSlideData {
  id?: string;
  type: 'BENTO_GRID';
}

/**
 * Discriminated union matching `insta-api`'s `SlideBlock.java` sealed interface.
 */
export type SlideBlock =
  | RepoHeroSlideBlock
  | PainCureSlideBlock
  | CodeDiffSlideBlock
  | DeepDiveGridSlideBlock
  | DiagramSlideBlock
  | QuickstartCtaSlideBlock
  | StepCodeSlideBlock
  | VsTableSlideBlock
  | HookStatSlideBlock
  | BentoGridSlideBlock;

export type SlideBlockType = SlideBlock['type'];

export interface CarouselData {
  topic?: string;
  caption?: string;
  hashtags?: string[];
  slide1?: Slide1Data;
  slide2?: Slide2Data;
  slide3?: Slide3Data;
  slide4?: Slide4Data;
  slide5?: Slide5Data;
  /** Optional polymorphic slide blocks for variable-length decks. */
  slides?: SlideBlock[];
}

export interface BaseSlideProps<T> {
  slideData?: T;
  slideNumber?: number;
  totalSlides?: number;
  headerTheme?: string;
  handle?: string;
  isScalingActive: boolean;
  aspectRatio?: AspectRatio;
  showSafeZone?: boolean;
  brandTokens?: BrandKitTokens;
  isCustomBrandKit?: boolean;
  exportSingleSlide: (slideNumber: number) => void;
  onOverflowChange?: (slideNumber: number, isOverflowing: boolean) => void;
}
