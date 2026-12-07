export function centeredTop(viewport: number, content: number, min: number) {
  return Math.max(min, (viewport - content) / 2);
}

type RevealInput = {
  contentBottom: number;
  viewport: number;
  keyboard: number;
  scrollY: number;
  margin: number;
};

export function revealOffset({ contentBottom, viewport, keyboard, scrollY, margin }: RevealInput) {
  const visibleHeight = viewport - keyboard - margin;
  return contentBottom > scrollY + visibleHeight ? contentBottom - visibleHeight : null;
}

type TargetInput = {
  contentTop: number;
  contentHeight: number;
  fieldBottom: number | null;
  viewport: number;
  keyboard: number;
  margin: number;
};

export function revealTarget({
  contentTop,
  contentHeight,
  fieldBottom,
  viewport,
  keyboard,
  margin,
}: TargetInput) {
  if (contentHeight > 0 && contentHeight <= viewport - keyboard - margin * 2) {
    return contentTop + contentHeight;
  }
  return fieldBottom;
}
