import QRCode from 'qrcode';
import { IMAGE_BUCKET } from './images';
import { supabase } from './supabase';

export const QR_RENDER_SIZE = 1024;
const QR_QUIET_ZONE = 4;
const LOGO_MAX_PIXELS = 256;

export interface QrLogo {
  dataUrl: string;
  width: number;
  height: number;
}

export interface QrArtifacts {
  svg: string;
  pngDataUrl: string;
}

export async function loadQrLogo(logoPath: string | null): Promise<QrLogo | null> {
  if (!logoPath) return null;
  try {
    const { data, error } = await supabase.storage.from(IMAGE_BUCKET).download(logoPath);
    if (error || !data) {
      console.warn('[admin:qr-logo]', error);
      return null;
    }
    const bitmap = await createImageBitmap(data);
    try {
      const scale = Math.min(1, LOGO_MAX_PIXELS / Math.max(bitmap.width, bitmap.height));
      const width = Math.round(bitmap.width * scale);
      const height = Math.round(bitmap.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) return null;
      context.drawImage(bitmap, 0, 0, width, height);
      return { dataUrl: canvas.toDataURL('image/png'), width, height };
    } finally {
      bitmap.close();
    }
  } catch (error) {
    console.warn('[admin:qr-logo]', error);
    return null;
  }
}

export function renderQrContent(siteUrl: string, quietZone = QR_QUIET_ZONE): string {
  const qr = QRCode.create(siteUrl, { errorCorrectionLevel: 'H' });
  const size = qr.modules.size;
  const total = size + quietZone * 2;
  const scale = QR_RENDER_SIZE / total;

  let modules = '';
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (qr.modules.get(row, col)) {
        modules += `M${col + quietZone} ${row + quietZone}h1v1h-1z`;
      }
    }
  }

  return [
    `<rect width="${QR_RENDER_SIZE}" height="${QR_RENDER_SIZE}" fill="#ffffff"/>`,
    `<path d="${modules}" fill="#000000" shape-rendering="crispEdges" transform="scale(${scale.toFixed(6)})"/>`,
  ].join('');
}

export function renderQrSvg(siteUrl: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${QR_RENDER_SIZE}" height="${QR_RENDER_SIZE}" viewBox="0 0 ${QR_RENDER_SIZE} ${QR_RENDER_SIZE}">${renderQrContent(siteUrl)}</svg>`;
}

export async function rasterizeSvg(svg: string, width: number, height: number): Promise<string> {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('No se pudo rasterizar el SVG.'));
      image.src = url;
    });
    if (typeof image.decode === 'function') await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No se pudo preparar el lienzo.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function generateQrArtifacts(siteUrl: string): Promise<QrArtifacts> {
  const svg = renderQrSvg(siteUrl);
  return { svg, pngDataUrl: await rasterizeSvg(svg, QR_RENDER_SIZE, QR_RENDER_SIZE) };
}

export function svgBlob(svg: string): Blob {
  return new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
}

export function triggerDownload(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
