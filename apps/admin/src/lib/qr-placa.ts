import { QR_RENDER_SIZE, rasterizeSvg, renderQrContent } from './qr';
import type { QrLogo } from './qr';

const PLACA_FONT_FAMILY = "Georgia, 'Times New Roman', serif";
const PAGE_WIDTH_MM = 70;
const PAGE_HEIGHT_MM = 100;
const CONTENT_WIDTH_MM = 58;
const CENTER_X_MM = PAGE_WIDTH_MM / 2;
const QR_SIZE_MM = 44;
const QR_X_MM = 13;
const QR_Y_MM = 35.5;
const QR_PANEL_X_MM = QR_X_MM;
const QR_PANEL_Y_MM = QR_Y_MM;
const QR_PANEL_SIZE_MM = QR_SIZE_MM;
const QR_QUIET_ZONE_MODULES = 2;
const LOGO_ZONE_WIDTH_MM = 36;
const LOGO_ZONE_HEIGHT_MM = 13;
const LOGO_ZONE_X_MM = CENTER_X_MM - LOGO_ZONE_WIDTH_MM / 2;
const LOGO_ZONE_Y_MM = 20.5;
const CTA_BASELINE_MM = 85.5;
const URL_LAST_BASELINE_MM = 94.5;
const PLACA_PNG_WIDTH = 827;
const PLACA_PNG_HEIGHT = 1181;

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
  context.font = `${weight} 100px ${PLACA_FONT_FAMILY}`;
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
  const name = fitText(input.name, CONTENT_WIDTH_MM, [7.5, 7, 6.5, 6, 5.5, 5], 2, 700);
  const url = fitText(displayUrl(input.siteUrl), CONTENT_WIDTH_MM, [3.6, 3.3, 3, 2.8], 2, 400);

  const nameSpans =
    name.lines.length === 1
      ? `<tspan x="${CENTER_X_MM}" y="11.5">${escapeXml(name.lines[0] ?? '')}</tspan>`
      : name.lines
          .map(
            (line, index) =>
              `<tspan x="${CENTER_X_MM}" y="${8.5 + index * name.fontMm * 1.15}">${escapeXml(line)}</tspan>`,
          )
          .join('');

  const urlLineHeight = url.fontMm * 1.2;
  const urlFirstBaseline = URL_LAST_BASELINE_MM - (url.lines.length - 1) * urlLineHeight;
  const urlSpans = url.lines
    .map(
      (line, index) =>
        `<tspan x="${CENTER_X_MM}" y="${urlFirstBaseline + index * urlLineHeight}">${escapeXml(line)}</tspan>`,
    )
    .join('');

  const logoImage =
    input.logo === null
      ? ''
      : `<image x="${LOGO_ZONE_X_MM}" y="${LOGO_ZONE_Y_MM}" width="${LOGO_ZONE_WIDTH_MM}" height="${LOGO_ZONE_HEIGHT_MM}" href="${input.logo.dataUrl}" xlink:href="${input.logo.dataUrl}" preserveAspectRatio="xMidYMid meet"/>`;

  return [
    `<rect width="${PAGE_WIDTH_MM}" height="${PAGE_HEIGHT_MM}" fill="#ffffff"/>`,
    `<text x="${CENTER_X_MM}" text-anchor="middle" font-family="${PLACA_FONT_FAMILY}" font-weight="700" fill="#111111" font-size="${name.fontMm}">${nameSpans}</text>`,
    logoImage,
    `<svg x="${QR_X_MM}" y="${QR_Y_MM}" width="${QR_SIZE_MM}" height="${QR_SIZE_MM}" viewBox="0 0 ${QR_RENDER_SIZE} ${QR_RENDER_SIZE}">${renderQrContent(input.siteUrl, QR_QUIET_ZONE_MODULES)}</svg>`,
    `<rect x="${QR_PANEL_X_MM}" y="${QR_PANEL_Y_MM}" width="${QR_PANEL_SIZE_MM}" height="${QR_PANEL_SIZE_MM}" fill="none" stroke="#111111" stroke-width="0.4"/>`,
    `<text x="${CENTER_X_MM}" y="${CTA_BASELINE_MM}" text-anchor="middle" font-family="${PLACA_FONT_FAMILY}" font-size="6.5" font-weight="700" fill="#111111">${escapeXml('Escaneá el menú')}</text>`,
    `<text x="${CENTER_X_MM}" text-anchor="middle" font-family="${PLACA_FONT_FAMILY}" font-weight="400" fill="#52525b" font-size="${url.fontMm}">${urlSpans}</text>`,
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
