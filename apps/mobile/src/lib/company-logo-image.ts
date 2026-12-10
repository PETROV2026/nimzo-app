import {
  type CompanyLogoBox,
  companyLogoContentBox,
  companyLogoCropBox,
  companyLogoFit,
  companyLogoMaxBytes,
} from '@nimzo/shared';
import { AlphaType, ColorType, Skia } from '@shopify/react-native-skia';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

const qualities = [0.9, 0.75, 0.6];
const sampleMaxPixels = 400;

export type PreparedLogo = { uri: string; type: 'image/webp' };

function samplePixels(base64: string, width: number, height: number) {
  const data = Skia.Data.fromBase64(base64);
  const image = Skia.Image.MakeImageFromEncoded(data);
  try {
    return image?.readPixels(0, 0, {
      width,
      height,
      colorType: ColorType.RGBA_8888,
      alphaType: AlphaType.Unpremul,
    });
  } finally {
    image?.dispose();
    data.dispose();
  }
}

async function contentBox(uri: string, width: number, height: number) {
  const scale = Math.min(1, sampleMaxPixels / Math.max(width, height));
  const context = ImageManipulator.manipulate(uri);
  if (scale < 1) {
    context.resize({ width: Math.round(width * scale), height: Math.round(height * scale) });
  }
  const sample = await context.renderAsync().finally(() => context.release());
  try {
    const saved = await sample.saveAsync({ format: SaveFormat.PNG, base64: true });
    new File(saved.uri).delete();
    if (!saved.base64) return null;
    const pixels = samplePixels(saved.base64, saved.width, saved.height);
    if (!(pixels instanceof Uint8Array)) return null;
    const box = companyLogoContentBox(pixels, saved.width, saved.height);
    return box && companyLogoCropBox(box, saved, { width, height });
  } finally {
    sample.release();
  }
}

export async function prepareCompanyLogo(
  uri: string,
  width: number,
  height: number,
): Promise<PreparedLogo | null> {
  const crop: CompanyLogoBox | null = await contentBox(uri, width, height).catch(() => null);
  const area = crop ?? { x: 0, y: 0, width, height };
  const size = companyLogoFit(area.width, area.height);
  const context = ImageManipulator.manipulate(uri);
  if (crop) {
    context.crop({ originX: crop.x, originY: crop.y, width: crop.width, height: crop.height });
  }
  if (size.width !== area.width || size.height !== area.height) context.resize(size);
  const image = await context.renderAsync().finally(() => context.release());
  try {
    for (const compress of qualities) {
      const saved = await image.saveAsync({ format: SaveFormat.WEBP, compress });
      const file = new File(saved.uri);
      if (file.size <= companyLogoMaxBytes) return { uri: saved.uri, type: 'image/webp' };
      file.delete();
    }
    return null;
  } finally {
    image.release();
  }
}
