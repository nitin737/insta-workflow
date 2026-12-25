import html2canvas from 'html2canvas';

const getFormattedDate = (): string => {
  const d = new Date();
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
};

const sanitizeFilePart = (value: string): string =>
  value.replace(/[/\\?%*:|"<>\s]+/g, '_').toLowerCase();

export interface ExportSlideOptions {
  slideIndex: number;
  baseFileName: string;
}

export const exportSlideElementAsPng = async ({
  slideIndex,
  baseFileName,
}: ExportSlideOptions): Promise<boolean> => {
  const id = `slide-${slideIndex}`;
  const el = document.getElementById(id);
  if (!el) return false;

  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const canvas = await html2canvas(el, {
    scale: 1,
    useCORS: true,
    backgroundColor: '#0B0F19',
    width: 1080,
    height: 1080,
    onclone: (clonedDoc) => {
      const clonedEl = clonedDoc.getElementById(id);
      const clonedWrap = clonedEl?.parentElement;
      const clonedSlot = clonedWrap?.closest('.slide-slot') as HTMLElement | null;
      if (clonedSlot) {
        clonedSlot.classList.remove('hidden-slide');
        clonedSlot.style.position = 'static';
        clonedSlot.style.visibility = 'visible';
      }
      if (clonedWrap) {
        clonedWrap.classList.add('actual-size');
        clonedWrap.style.transform = 'scale(1)';
      }
    },
  });

  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = `${sanitizeFilePart(baseFileName || 'carousel')}_slide_${slideIndex}_${getFormattedDate()}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return true;
};
