import Slide1 from './Slide1';
import Slide2 from './Slide2';
import Slide3 from './Slide3';
import Slide4 from './Slide4';
import Slide5 from './Slide5';
import DiagramSlide from './DiagramSlide';
import StepCodeSlide from './StepCodeSlide';
import VsTableSlide from './VsTableSlide';
import HookStatSlide from './HookStatSlide';
import BentoGridSlide from './BentoGridSlide';
import type { SlideBlock } from '../../types/carousel';
import type { AspectRatio } from '../../utils/slideHelpers';
import type { BrandKitTokens } from '../../utils/brandKitStore';

export interface SlideBlockRendererProps {
  block: SlideBlock;
  slideNumber: number;
  totalSlides: number;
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

export default function SlideBlockRenderer({
  block,
  slideNumber,
  totalSlides,
  headerTheme,
  handle,
  isScalingActive,
  aspectRatio,
  showSafeZone,
  brandTokens,
  isCustomBrandKit,
  exportSingleSlide,
  onOverflowChange,
}: SlideBlockRendererProps) {
  const shared = {
    slideNumber,
    totalSlides,
    handle,
    isScalingActive,
    aspectRatio,
    showSafeZone,
    brandTokens,
    isCustomBrandKit,
    exportSingleSlide,
    onOverflowChange,
  };

  switch (block.type) {
    case 'REPO_HERO':
      return <Slide1 slideData={block} headerTheme={headerTheme} {...shared} />;
    case 'PAIN_CURE':
      return <Slide2 slideData={block} {...shared} />;
    case 'CODE_DIFF':
      return <Slide3 slideData={block} {...shared} />;
    case 'DEEP_DIVE_GRID':
      return <Slide4 slideData={block} {...shared} />;
    case 'BENTO_GRID':
      return <BentoGridSlide slideData={block} {...shared} />;
    case 'DIAGRAM':
      return <DiagramSlide slideData={block} {...shared} />;
    case 'QUICKSTART_CTA':
      return <Slide5 slideData={block} {...shared} />;
    case 'STEP_CODE':
      return <StepCodeSlide slideData={block} {...shared} />;
    case 'VS_TABLE':
      return <VsTableSlide slideData={block} {...shared} />;
    case 'HOOK_STAT':
      return <HookStatSlide slideData={block} {...shared} />;
  }
}
