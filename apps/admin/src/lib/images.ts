import { cardImagePath, storagePublicUrl } from '@carta/core';
import { supabase } from './supabase';

export const IMAGE_BUCKET = 'product-images';
export const MAX_DIMENSION = 1280;
export const CARD_WIDTH = 640;
export const CARD_HEIGHT = 480;
export const LOGO_MAX_DIMENSION = 512;
export const MAX_INPUT_BYTES = 10 * 1024 * 1024;
export const TARGET_OUTPUT_BYTES = 200 * 1024;
export const CARD_TARGET_OUTPUT_BYTES = 60 * 1024;
export const LOGO_TARGET_OUTPUT_BYTES = 100 * 1024;
export const OUTPUT_QUALITY = 0.8;
export const MIN_OUTPUT_QUALITY = 0.5;
export const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export class ImageError extends Error {
  constructor(message: string, cause?: unknown) {
    super(message);
    this.name = 'ImageError';
    this.cause = cause;
  }
}

function assertAcceptedFile(file: File): void {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    throw new ImageError('Formato no soportado. Usá JPG, PNG o WebP.');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new ImageError('La imagen es demasiado grande (máx. 10 MB).');
  }
}

async function decodeImage(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    return createImageBitmap(file, { imageOrientation: 'from-image' });
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new ImageError('No se pudo leer la imagen.'));
      img.src = url;
    });
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function scaleToMax(
  source: ImageBitmap | HTMLImageElement,
  maxDimension: number,
): {
  width: number;
  height: number;
} {
  const scale = Math.min(1, maxDimension / Math.max(source.width, source.height));
  return {
    width: Math.round(source.width * scale),
    height: Math.round(source.height * scale),
  };
}

async function encode(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob> {
  const webp = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/webp', quality),
  );
  if (webp) return webp;
  const jpeg = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', quality),
  );
  if (!jpeg) throw new ImageError('No se pudo optimizar la imagen.');
  return jpeg;
}

async function encodeToTarget(canvas: HTMLCanvasElement, targetBytes: number): Promise<Blob> {
  let quality = OUTPUT_QUALITY;
  let blob = await encode(canvas, quality);
  while (blob.size > targetBytes && quality > MIN_OUTPUT_QUALITY) {
    quality = Math.round((quality - 0.1) * 10) / 10;
    blob = await encode(canvas, quality);
  }
  return blob;
}

export interface OptimizedEntityImage {
  full: Blob;
  card?: Blob;
}

export async function optimizeEntityImage(
  entity: ImageEntity,
  file: File,
): Promise<OptimizedEntityImage> {
  assertAcceptedFile(file);
  const source = await decodeImage(file);
  try {
    const isBusiness = entity === 'business';
    const fullSize = scaleToMax(source, isBusiness ? LOGO_MAX_DIMENSION : MAX_DIMENSION);
    const fullCanvas = document.createElement('canvas');
    fullCanvas.width = fullSize.width;
    fullCanvas.height = fullSize.height;
    const fullCtx = fullCanvas.getContext('2d');
    if (!fullCtx) throw new ImageError('No se pudo preparar el lienzo.');
    fullCtx.drawImage(source, 0, 0, fullSize.width, fullSize.height);
    const full = await encodeToTarget(
      fullCanvas,
      isBusiness ? LOGO_TARGET_OUTPUT_BYTES : TARGET_OUTPUT_BYTES,
    );
    if (isBusiness) return { full };

    const cardCanvas = document.createElement('canvas');
    cardCanvas.width = CARD_WIDTH;
    cardCanvas.height = CARD_HEIGHT;
    const cardCtx = cardCanvas.getContext('2d');
    if (!cardCtx) throw new ImageError('No se pudo preparar el lienzo.');
    const targetAspect = CARD_WIDTH / CARD_HEIGHT;
    let sx = 0;
    let sy = 0;
    let sw = source.width;
    let sh = source.height;
    if (source.width / source.height > targetAspect) {
      sw = Math.round(source.height * targetAspect);
      sx = Math.round((source.width - sw) / 2);
    } else {
      sh = Math.round(source.width / targetAspect);
      sy = Math.round((source.height - sh) / 2);
    }
    cardCtx.drawImage(source, sx, sy, sw, sh, 0, 0, CARD_WIDTH, CARD_HEIGHT);
    const card = await encodeToTarget(cardCanvas, CARD_TARGET_OUTPUT_BYTES);
    return { full, card };
  } finally {
    if ('close' in source) source.close();
  }
}

export type ImageEntity = 'product' | 'business';
export type ImageFolder = 'products' | 'logos';

const FOLDER_BY_ENTITY: Record<ImageEntity, ImageFolder> = {
  product: 'products',
  business: 'logos',
};

export function buildObjectPath(
  businessId: number,
  folder: ImageFolder,
  extension: 'webp' | 'jpeg',
): string {
  return `${businessId}/${folder}/${crypto.randomUUID()}.${extension}`;
}

function blobExtension(blob: Blob): 'webp' | 'jpeg' {
  return blob.type === 'image/webp' ? 'webp' : 'jpeg';
}

export async function uploadEntityImage(
  entity: ImageEntity,
  businessId: number,
  image: OptimizedEntityImage,
): Promise<string> {
  const fullPath = buildObjectPath(businessId, FOLDER_BY_ENTITY[entity], blobExtension(image.full));
  const { error } = await supabase.storage
    .from(IMAGE_BUCKET)
    .upload(fullPath, image.full, {
      contentType: image.full.type,
      cacheControl: '31536000',
      upsert: false,
    });
  if (error) throw new ImageError('No se pudo subir la imagen. Reintentá.', error);

  if (image.card) {
    const { error: cardError } = await supabase.storage
      .from(IMAGE_BUCKET)
      .upload(cardImagePath(fullPath), image.card, {
        contentType: image.card.type,
        cacheControl: '31536000',
        upsert: false,
      });
    if (cardError) {
      try {
        await deleteImageObject(fullPath);
      } catch (cleanupError) {
        console.error(
          '[admin:image-cleanup]',
          cleanupError instanceof ImageError ? (cleanupError.cause ?? cleanupError) : cleanupError,
        );
      }
      throw new ImageError('No se pudo subir la imagen. Reintentá.', cardError);
    }
  }

  return fullPath;
}

export async function deleteImageObject(path: string): Promise<void> {
  const { error } = await supabase.storage.from(IMAGE_BUCKET).remove([path]);
  if (error) throw new ImageError('No se pudo borrar la imagen. Reintentá.', error);

  const { error: cardError } = await supabase.storage
    .from(IMAGE_BUCKET)
    .remove([cardImagePath(path)]);
  if (cardError) {
    console.error('[admin:image-cleanup]', cardError);
  }
}

export function getPublicImageUrl(path: string): string {
  return storagePublicUrl(import.meta.env.PUBLIC_SUPABASE_URL, IMAGE_BUCKET, path);
}