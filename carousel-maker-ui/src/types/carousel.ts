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
  resources?: Slide5Resource[];
  ctas?: Slide5Cta[];
  backgroundImage?: string;
}

export interface CarouselData {
  topic?: string;
  caption?: string;
  hashtags?: string[];
  slide1?: Slide1Data;
  slide2?: Slide2Data;
  slide3?: Slide3Data;
  slide4?: Slide4Data;
  slide5?: Slide5Data;
  /** Optional polymorphic slide blocks (pass-through reserved for variable-length decks). */
  slides?: unknown[];
}

export interface BaseSlideProps<T> {
  slideData?: T;
  headerTheme?: string;
  handle?: string;
  isScalingActive: boolean;
  aspectRatio?: AspectRatio;
  brandTokens?: BrandKitTokens;
  isCustomBrandKit?: boolean;
  exportSingleSlide: (slideNumber: number) => void;
}
