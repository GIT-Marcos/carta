import { QR_RENDER_SIZE, rasterizeSvg, renderQrContent } from './qr';
import type { QrLogo } from './qr';

const PAGE_WIDTH_MM = 105;
const PAGE_HEIGHT_MM = 148;
const CONTENT_WIDTH_MM = 85;
const QR_SIZE_MM = 55;
const QR_X_MM = 25;
const QR_Y_MM = 46;
const CTA_BASELINE_MM = 114;
const URL_BASELINE_MM = 125;
const PLACA_PNG_WIDTH = 1240;
const PLACA_PNG_HEIGHT = 1748;

export interface PlacaInput {
  name: string;
  siteUrl: string;
  logo: QrLogo | null;
}

export interface PlacaArtifacts {
  svg: string;
  pngDataUrl: string;
}

function displayUrl(siteUrl: string): string {
  return siteUrl.replace(/^https?:\/\//i, '');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function measureText(text: string, fontMm: number, weight: 400 | 700): number {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return text.length * fontMm * 0.55;
  context.font = `${weight} 100px Arial, Helvetica, sans-serif`;
  return (context.measureText(text).width / 100) * fontMm;
}

function wrapText(
  text: string,
  maxWidthMm: number,
  fontMm: number,
  maxLines: number,
  weight: 400 | 700,
): { lines: string[]; truncated: boolean } {
  const normalized = text.trim().replace(/\s+/g, ' ');
  if (!normalized) return { lines: [], truncated: false };

  const words: string[] = [];
  for (const word of normalized.split(' ')) {
    if (measureText(word, fontMm, weight) <= maxWidthMm) {
      words.push(word);
      continue;
    }
    let chunk = '';
    for (const char of Array.from(word)) {
      if (chunk && measureText(chunk + char, fontMm, weight) > maxWidthMm) {
        words.push(chunk);
        chunk = char;
      } else {
        chunk += char;
      }
    }
    if (chunk) words.push(chunk);
  }

  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (!current || measureText(candidate, fontMm, weight) <= maxWidthMm) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  if (lines.length <= maxLines) return { lines, truncated: false };

  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1] ?? '';
  while (last.length > 0 && measureText(`${last}…`, fontMm, weight) > maxWidthMm) {
    const chars = Array.from(last);
    chars.pop();
    last = chars.join('');
  }
  kept[maxLines - 1] = `${last.trimEnd()}…`;
  return { lines: kept, truncated: true };
}

function fitText(
  text: string,
  maxWidthMm: number,
  sizesMm: number[],
  maxLines: number,
  weight: 400 | 700,
): { lines: string[]; fontMm: number; truncated: boolean } {
  const first = sizesMm[0] ?? 5;
  let result = { lines: [] as string[], fontMm: first, truncated: true };
  for (const fontMm of sizesMm) {
    const wrapped = wrapText(text, maxWidthMm, fontMm, maxLines, weight);
    result = { lines: wrapped.lines, fontMm, truncated: wrapped.truncated };
    if (!wrapped.truncated) break;
  }
  return result;
}

function placaBody(input: PlacaInput): string {
  const name = fitText(input.name, CONTENT_WIDTH_MM, [8, 7, 6, 5.5, 5], 2, 700);
  const url = fitText(displayUrl(input.siteUrl), CONTENT_WIDTH_MM, [4.2, 3.8, 3.4, 3.1], 3, 400);

  const nameSpans =
    name.lines.length === 1
      ? `<tspan x="52.5" y="24">${escapeXml(name.lines[0] ?? '')}</tspan>`
      : name.lines
          .map(
            (line, index) =>
              `<tspan x="52.5" y="${index === 0 ? 19 : 19 + name.fontMm * 1.25}">${escapeXml(line)}</tspan>`,
          )
          .join('');

  const urlSpans =
    url.lines.length === 1
      ? `<tspan x="52.5" y="${URL_BASELINE_MM}">${escapeXml(url.lines[0] ?? '')}</tspan>`
      : url.lines
          .map(
            (line, index) =>
              `<tspan x="52.5" y="${URL_BASELINE_MM - 4 + index * url.fontMm * 1.25}">${escapeXml(line)}</tspan>`,
          )
          .join('');

  return [
    `<rect width="${PAGE_WIDTH_MM}" height="${PAGE_HEIGHT_MM}" fill="#ffffff"/>`,
    `<text x="52.5" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" fill="#111111" font-size="${name.fontMm}">${nameSpans}</text>`,
    `<svg x="${QR_X_MM}" y="${QR_Y_MM}" width="${QR_SIZE_MM}" height="${QR_SIZE_MM}" viewBox="0 0 ${QR_RENDER_SIZE} ${QR_RENDER_SIZE}">${renderQrContent(input.siteUrl, input.logo)}</svg>`,
    `<text x="52.5" y="${CTA_BASELINE_MM}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="6.5" font-weight="700" fill="#111111">${escapeXml('Escaneá el menú')}</text>`,
    `<text x="52.5" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="400" fill="#52525b" font-size="${url.fontMm}">${urlSpans}</text>`,
  ].join('');
}

export function renderPlacaSvg(input: PlacaInput): string {
  const title = escapeXml(`Placa del catálogo de ${input.name}`);
  const desc = escapeXml(`Escaneá el QR para abrir ${displayUrl(input.siteUrl)}`);
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${PAGE_WIDTH_MM}mm" height="${PAGE_HEIGHT_MM}mm" viewBox="0 0 ${PAGE_WIDTH_MM} ${PAGE_HEIGHT_MM}"><title>${title}</title><desc>${desc}</desc>${placaBody(input)}</svg>`;
}

export async function generatePlacaArtifacts(input: PlacaInput): Promise<PlacaArtifacts> {
  const svg = renderPlacaSvg(input);
  const rasterSvg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${PLACA_PNG_WIDTH}" height="${PLACA_PNG_HEIGHT}" viewBox="0 0 ${PAGE_WIDTH_MM} ${PAGE_HEIGHT_MM}">${placaBody(input)}</svg>`;
  return { svg, pngDataUrl: await rasterizeSvg(rasterSvg, PLACA_PNG_WIDTH, PLACA_PNG_HEIGHT) };
}
