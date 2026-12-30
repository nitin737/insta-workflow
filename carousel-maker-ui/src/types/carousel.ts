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

export interface DiagramNode {
  id: string;
  label: string;
  sublabel?: string;
  kind?: string;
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

/**
 * Discriminated union matching `insta-api`'s `SlideBlock.java` sealed interface.
 */
export type SlideBlock =
  | RepoHeroSlideBlock
  | PainCureSlideBlock
  | CodeDiffSlideBlock
  | DeepDiveGridSlideBlock
  | DiagramSlideBlock
  | QuickstartCtaSlideBlock;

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
