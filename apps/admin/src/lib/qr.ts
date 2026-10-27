import QRCode from 'qrcode';

export interface QrArtifacts {
  svg: string;
  pngDataUrl: string;
}

export async function generateQrArtifacts(siteUrl: string): Promise<QrArtifacts> {
  const svg = await QRCode.toString(siteUrl, { type: 'svg', errorCorrectionLevel: 'M' });
  const pngDataUrl = await QRCode.toDataURL(siteUrl, { errorCorrectionLevel: 'M', width: 1024 });
  return { svg, pngDataUrl };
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
