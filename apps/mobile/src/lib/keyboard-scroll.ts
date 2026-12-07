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
