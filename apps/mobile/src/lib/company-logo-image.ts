import { companyLogoFit, companyLogoMaxBytes } from '@nimzo/shared';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

const qualities = [0.9, 0.75, 0.6];

export type PreparedLogo = { uri: string; type: 'image/webp' };

export async function prepareCompanyLogo(
  uri: string,
  width: number,
  height: number,
): Promise<PreparedLogo | null> {
  const size = companyLogoFit(width, height);
  const context = ImageManipulator.manipulate(uri);
  if (size.width !== width || size.height !== height) context.resize(size);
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
