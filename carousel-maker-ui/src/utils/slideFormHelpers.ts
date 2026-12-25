import type {
  CarouselData,
  Slide1Data,
  Slide2Data,
  Slide3Data,
  Slide4Data,
  Slide4Point,
  Slide5Cta,
  Slide5Data,
  Slide5Resource,
} from '../types/carousel.ts';

export type EditorMode = 'form' | 'json';
export type SlideNumber = 1 | 2 | 3 | 4 | 5;
export type SlideKey = 'slide1' | 'slide2' | 'slide3' | 'slide4' | 'slide5';

export const DEFAULT_EDITOR_MODE: EditorMode = 'form';
export const SLIDE_NUMBERS: readonly SlideNumber[] = [1, 2, 3, 4, 5];

export interface SlideTabMeta {
  num: SlideNumber;
  key: SlideKey;
  shortLabel: string;
  label: string;
}

export const SLIDE_TABS: readonly SlideTabMeta[] = [
  { num: 1, key: 'slide1', shortLabel: 'S1', label: 'Repo Hero' },
  { num: 2, key: 'slide2', shortLabel: 'S2', label: 'Problem & Cure' },
  { num: 3, key: 'slide3', shortLabel: 'S3', label: 'Code Compare' },
  { num: 4, key: 'slide4', shortLabel: 'S4', label: 'Key Points' },
  { num: 5, key: 'slide5', shortLabel: 'S5', label: 'Quickstart' },
];

export type SlideDataMap = {
  slide1: Slide1Data;
  slide2: Slide2Data;
  slide3: Slide3Data;
  slide4: Slide4Data;
  slide5: Slide5Data;
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export const parseEditorMode = (raw: unknown): EditorMode =>
  raw === 'json' ? 'json' : DEFAULT_EDITOR_MODE;

export const parseStrictCarouselObject = (raw: string): CarouselData => {
  const parsed: unknown = JSON.parse(raw);
  if (!isPlainObject(parsed)) {
    throw new Error('Root JSON value must be an object.');
  }
  return parsed as CarouselData;
};

export interface SwitchToFormCheck {
  allowed: boolean;
  error: string | null;
}

export const validateSwitchToFormMode = (
  jsonInput: string,
  jsonError: string | null,
): SwitchToFormCheck => {
  if (jsonError) {
    return { allowed: false, error: jsonError };
  }
  if (!jsonInput.trim()) {
    return { allowed: true, error: null };
  }
  try {
    parseStrictCarouselObject(jsonInput);
    return { allowed: true, error: null };
  } catch (err: unknown) {
    return {
      allowed: false,
      error: err instanceof Error ? err.message : 'Invalid JSON.',
    };
  }
};

export const getSlideObject = <K extends SlideKey>(
  data: CarouselData | null | undefined,
  slideKey: K,
): Record<string, unknown> & SlideDataMap[K] => {
  const raw = isPlainObject(data) ? data[slideKey] : undefined;
  return (isPlainObject(raw) ? raw : {}) as Record<string, unknown> & SlideDataMap[K];
};

export const getStringField = (
  slide: Record<string, unknown>,
  field: string,
): string => {
  const value = slide[field];
  if (typeof value === 'string') return value;
  return '';
};

export const getNumberFieldInput = (
  slide: Record<string, unknown>,
  field: string,
): string => {
  const value = slide[field];
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
};

export const parseOptionalNumber = (raw: string): number | undefined => {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return undefined;
  return num;
};

export const getStringList = (
  slide: Record<string, unknown>,
  field: string,
): string[] => {
  const value = slide[field];
  if (!Array.isArray(value)) return [];
  return value.map((item) => (typeof item === 'string' ? item : String(item ?? '')));
};

export const getObjectList = <T extends object>(
  slide: Record<string, unknown>,
  field: string,
): (Record<string, unknown> & Partial<T>)[] => {
  const value = slide[field];
  if (!Array.isArray(value)) return [];
  return value.map((item) =>
    isPlainObject(item) ? (item as Record<string, unknown> & Partial<T>) : ({} as Record<string, unknown> & Partial<T>),
  );
};

export const updateSlideField = <K extends SlideKey>(
  data: CarouselData | null | undefined,
  slideKey: K,
  field: string,
  value: unknown,
): CarouselData => {
  const base = isPlainObject(data) ? data : {};
  const currentSlide = getSlideObject(base as CarouselData, slideKey);
  const nextSlide: Record<string, unknown> = { ...currentSlide };

  if (value === undefined) {
    delete nextSlide[field];
  } else {
    nextSlide[field] = value;
  }

  return {
    ...base,
    [slideKey]: nextSlide,
  } as CarouselData;
};

export const addSlideListItem = <K extends SlideKey, T>(
  data: CarouselData | null | undefined,
  slideKey: K,
  field: string,
  newItem: T,
): CarouselData => {
  const currentSlide = getSlideObject(data, slideKey);
  const rawList = currentSlide[field];
  const currentList = Array.isArray(rawList) ? rawList : [];
  return updateSlideField(data, slideKey, field, [...currentList, newItem]);
};

export const updateSlideStringListItem = <K extends SlideKey>(
  data: CarouselData | null | undefined,
  slideKey: K,
  field: string,
  index: number,
  value: string,
): CarouselData => {
  const currentSlide = getSlideObject(data, slideKey);
  const rawList = currentSlide[field];
  if (!Array.isArray(rawList) || index < 0 || index >= rawList.length) {
    return (isPlainObject(data) ? data : {}) as CarouselData;
  }
  const nextList = rawList.slice();
  nextList[index] = value;
  return updateSlideField(data, slideKey, field, nextList);
};

export const updateSlideObjectListItem = <
  K extends SlideKey,
  T extends Slide4Point | Slide5Resource | Slide5Cta,
>(
  data: CarouselData | null | undefined,
  slideKey: K,
  field: string,
  index: number,
  patch: Partial<T>,
): CarouselData => {
  const currentSlide = getSlideObject(data, slideKey);
  const rawList = currentSlide[field];
  if (!Array.isArray(rawList) || index < 0 || index >= rawList.length) {
    return (isPlainObject(data) ? data : {}) as CarouselData;
  }
  const currentItem = isPlainObject(rawList[index]) ? rawList[index] : {};
  const nextList = rawList.slice();
  nextList[index] = { ...currentItem, ...patch };
  return updateSlideField(data, slideKey, field, nextList);
};

export const removeSlideListItem = <K extends SlideKey>(
  data: CarouselData | null | undefined,
  slideKey: K,
  field: string,
  index: number,
): CarouselData => {
  const currentSlide = getSlideObject(data, slideKey);
  const rawList = currentSlide[field];
  if (!Array.isArray(rawList) || index < 0 || index >= rawList.length) {
    return (isPlainObject(data) ? data : {}) as CarouselData;
  }
  const nextList = rawList.filter((_, i) => i !== index);
  return updateSlideField(data, slideKey, field, nextList);
};
