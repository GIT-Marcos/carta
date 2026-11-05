import { storagePublicUrl } from '@pedidos/core';
import { supabase } from './supabase';

export const IMAGE_BUCKET = 'product-images';
export const MAX_DIMENSION = 1280;
export const MAX_INPUT_BYTES = 10 * 1024 * 1024;
export const TARGET_OUTPUT_BYTES = 200 * 1024;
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

function scaleToMax(source: ImageBitmap | HTMLImageElement): {
  width: number;
  height: number;
} {
  const scale = Math.min(1, MAX_DIMENSION / Math.max(source.width, source.height));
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

export async function optimizeImage(file: File): Promise<Blob> {
  assertAcceptedFile(file);
  const source = await decodeImage(file);
  try {
    const { width, height } = scaleToMax(source);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new ImageError('No se pudo preparar el lienzo.');
    ctx.drawImage(source, 0, 0, width, height);

    let quality = OUTPUT_QUALITY;
    let blob = await encode(canvas, quality);
    while (blob.size > TARGET_OUTPUT_BYTES && quality > MIN_OUTPUT_QUALITY) {
      quality = Math.round((quality - 0.1) * 10) / 10;
      blob = await encode(canvas, quality);
    }
    return blob;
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
  blob: Blob,
): Promise<string> {
  const path = buildObjectPath(businessId, FOLDER_BY_ENTITY[entity], blobExtension(blob));
  const { error } = await supabase.storage
    .from(IMAGE_BUCKET)
    .upload(path, blob, {
      contentType: blob.type,
      cacheControl: '31536000',
      upsert: false,
    });
  if (error) throw new ImageError('No se pudo subir la imagen. Reintentá.', error);
  return path;
}

export async function deleteImageObject(path: string): Promise<void> {
  const { error } = await supabase.storage.from(IMAGE_BUCKET).remove([path]);
  if (error) throw new ImageError('No se pudo borrar la imagen. Reintentá.', error);
}

export function getPublicImageUrl(path: string): string {
  return storagePublicUrl(import.meta.env.PUBLIC_SUPABASE_URL, IMAGE_BUCKET, path);
}