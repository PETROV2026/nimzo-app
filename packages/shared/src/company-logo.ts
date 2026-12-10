export const companyLogoBucket = 'company-logos';
export const companyLogoMaxBytes = 524288;
export const companyLogoMinPixels = 300;
export const companyLogoTypes = ['image/png', 'image/webp'] as const;

export type CompanyLogoFile = { type: string; bytes: number; width: number; height: number };

export function companyLogoProblem({ type, bytes, width, height }: CompanyLogoFile) {
  if (!(companyLogoTypes as readonly string[]).includes(type))
    return 'El archivo debe estar en formato PNG o WebP.';
  if (bytes > companyLogoMaxBytes)
    return 'El logotipo pesa más de 512 KB. Reduce el tamaño de la imagen.';
  if (Math.max(width, height) < companyLogoMinPixels) {
    return `El logotipo es demasiado pequeño. Debe medir al menos ${companyLogoMinPixels} px en su lado más largo.`;
  }
  return null;
}

export const companyLogoMaxPixels = 1000;
export const companyLogoSourceTypes = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/heic',
  'image/heif',
] as const;

export function companyLogoSourceProblem({ type, width, height }: Omit<CompanyLogoFile, 'bytes'>) {
  if (!(companyLogoSourceTypes as readonly string[]).includes(type)) {
    return 'Selecciona una imagen en formato PNG, JPG o WebP.';
  }
  if (Math.max(width, height) < companyLogoMinPixels) {
    return `El logotipo es demasiado pequeño. Debe medir al menos ${companyLogoMinPixels} px en su lado más largo.`;
  }
  return null;
}

export function companyLogoFit(width: number, height: number) {
  const scale = Math.min(1, companyLogoMaxPixels / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

export type CompanyLogoBox = { x: number; y: number; width: number; height: number };

const transparentAlpha = 16;
const cornerTolerance = 24;
const contentTolerance = 40;

function channelDistance(pixels: ArrayLike<number>, at: number, color: readonly number[]) {
  return Math.max(
    Math.abs((pixels[at] ?? 0) - (color[0] ?? 0)),
    Math.abs((pixels[at + 1] ?? 0) - (color[1] ?? 0)),
    Math.abs((pixels[at + 2] ?? 0) - (color[2] ?? 0)),
  );
}

function backgroundOf(pixels: ArrayLike<number>, width: number, height: number) {
  const corners = [0, width - 1, (height - 1) * width, height * width - 1].map(
    (index) => index * 4,
  );
  const alphas = corners.map((at) => pixels[at + 3] ?? 0);
  if (alphas.every((alpha) => alpha < transparentAlpha)) return 'transparent' as const;
  if (alphas.some((alpha) => alpha < 255 - transparentAlpha)) return null;
  const first = corners[0] ?? 0;
  const color = [pixels[first] ?? 0, pixels[first + 1] ?? 0, pixels[first + 2] ?? 0];
  return corners.every((at) => channelDistance(pixels, at, color) <= cornerTolerance)
    ? color
    : null;
}

export function companyLogoContentBox(
  pixels: ArrayLike<number>,
  width: number,
  height: number,
): CompanyLogoBox | null {
  const background = backgroundOf(pixels, width, height);
  if (!background) return null;
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4;
      const alpha = pixels[at + 3] ?? 0;
      const content =
        background === 'transparent'
          ? alpha >= transparentAlpha
          : alpha >= transparentAlpha && channelDistance(pixels, at, background) > contentTolerance;
      if (!content) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  if (right < 0) return null;
  const pad = Math.max(4, Math.round(0.02 * Math.max(right - left + 1, bottom - top + 1)));
  const x = Math.max(0, left - pad);
  const y = Math.max(0, top - pad);
  const box = {
    x,
    y,
    width: Math.min(width, right + 1 + pad) - x,
    height: Math.min(height, bottom + 1 + pad) - y,
  };
  return box.width >= 0.95 * width && box.height >= 0.95 * height ? null : box;
}

type Size = { width: number; height: number };

export function companyLogoCropBox(
  box: CompanyLogoBox,
  sample: Size,
  source: Size,
): CompanyLogoBox {
  const scaleX = source.width / sample.width;
  const scaleY = source.height / sample.height;
  const x = Math.max(0, Math.floor(box.x * scaleX));
  const y = Math.max(0, Math.floor(box.y * scaleY));
  return {
    x,
    y,
    width: Math.min(source.width, Math.ceil((box.x + box.width) * scaleX)) - x,
    height: Math.min(source.height, Math.ceil((box.y + box.height) * scaleY)) - y,
  };
}
