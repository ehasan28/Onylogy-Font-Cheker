import type { RgbaColor } from '../types';

/**
 * Slim color parser/serializer — only what we need for typography contrast.
 * No culori dependency: supports hex (#rgb/#rgba/#rrggbb/#rrggbbaa), rgb(),
 * rgba(), hsl(), hsla(), and the common CSS named colors that show up in
 * computed styles ("transparent", "currentcolor" → null).
 */

export function parseColor(input: string | null | undefined): RgbaColor | null {
  if (!input) return null;
  const raw = input.trim().toLowerCase();
  if (!raw || raw === 'transparent' || raw === 'currentcolor' || raw === 'inherit') {
    if (raw === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
    return null;
  }

  if (raw === 'currentcolor' || raw === 'current-color') return null;
  if (raw[0] === '#') return parseHex(raw);

  const fnMatch = raw.match(/^(rgba?|hsla?)\s*\(([^)]+)\)$/);
  if (fnMatch) {
    const fn = fnMatch[1];
    const parts = fnMatch[2]
      .split(/[\s,/]+/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (fn.startsWith('rgb')) return parseRgbParts(parts);
    if (fn.startsWith('hsl')) return parseHslParts(parts);
  }

  // ── Modern CSS Color Level 4 spaces ──────────────────────────────
  const modern = parseModernColor(raw);
  if (modern) return modern;

  // Named colors — small lookup table for the common ones in computed styles.
  const named = NAMED_COLORS[raw];
  if (named) return parseHex(named);

  return null;
}

function parseHex(hex: string): RgbaColor | null {
  let s = hex.replace(/^#/, '');
  if (s.length === 3 || s.length === 4) {
    s = s
      .split('')
      .map((c) => c + c)
      .join('');
  }
  if (s.length !== 6 && s.length !== 8) return null;
  const r = parseInt(s.slice(0, 2), 16);
  const g = parseInt(s.slice(2, 4), 16);
  const b = parseInt(s.slice(4, 6), 16);
  const a = s.length === 8 ? parseInt(s.slice(6, 8), 16) / 255 : 1;
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
  return { r, g, b, a };
}

function parseRgbParts(parts: string[]): RgbaColor | null {
  if (parts.length < 3) return null;
  const r = parseChannel(parts[0]);
  const g = parseChannel(parts[1]);
  const b = parseChannel(parts[2]);
  const a = parts[3] != null ? parseAlpha(parts[3]) : 1;
  if ([r, g, b].some((n) => Number.isNaN(n))) return null;
  return { r, g, b, a };
}

function parseChannel(s: string): number {
  if (s.endsWith('%')) return Math.round((parseFloat(s) / 100) * 255);
  return Math.round(parseFloat(s));
}

function parseAlpha(s: string): number {
  if (s.endsWith('%')) return parseFloat(s) / 100;
  return parseFloat(s);
}

function parseHslParts(parts: string[]): RgbaColor | null {
  if (parts.length < 3) return null;
  const h = parseFloat(parts[0]);
  const sPct = parseFloat(parts[1]) / 100;
  const lPct = parseFloat(parts[2]) / 100;
  const a = parts[3] != null ? parseAlpha(parts[3]) : 1;
  if ([h, sPct, lPct].some((n) => Number.isNaN(n))) return null;
  const { r, g, b } = hslToRgb(h, sPct, lPct);
  return { r, g, b, a };
}

function hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r1 = 0, g1 = 0, b1 = 0;
  if (h < 60) [r1, g1, b1] = [c, x, 0];
  else if (h < 120) [r1, g1, b1] = [x, c, 0];
  else if (h < 180) [r1, g1, b1] = [0, c, x];
  else if (h < 240) [r1, g1, b1] = [0, x, c];
  else if (h < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

export function rgbaToHex(rgba: RgbaColor): string {
  const r = clampByte(rgba.r).toString(16).padStart(2, '0');
  const g = clampByte(rgba.g).toString(16).padStart(2, '0');
  const b = clampByte(rgba.b).toString(16).padStart(2, '0');
  if (rgba.a < 1) {
    const a = clampByte(Math.round(rgba.a * 255)).toString(16).padStart(2, '0');
    return `#${r}${g}${b}${a}`;
  }
  return `#${r}${g}${b}`;
}

function clampByte(n: number): number {
  if (Number.isNaN(n)) return 0;
  if (n < 0) return 0;
  if (n > 255) return 255;
  return Math.round(n);
}

/**
 * Composite a (possibly translucent) foreground over a background to compute
 * the effective opaque color. Used for contrast when an element's color has
 * alpha < 1.
 */
export function compose(fg: RgbaColor, bg: RgbaColor): RgbaColor {
  const a = fg.a + bg.a * (1 - fg.a);
  if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
  const r = (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a;
  const g = (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a;
  const b = (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a;
  return { r, g, b, a };
}

const NAMED_COLORS: Record<string, string> = {
  black: '#000000',
  white: '#ffffff',
  red: '#ff0000',
  green: '#008000',
  blue: '#0000ff',
  gray: '#808080',
  grey: '#808080',
  silver: '#c0c0c0',
  maroon: '#800000',
  yellow: '#ffff00',
  olive: '#808000',
  lime: '#00ff00',
  aqua: '#00ffff',
  cyan: '#00ffff',
  teal: '#008080',
  navy: '#000080',
  fuchsia: '#ff00ff',
  magenta: '#ff00ff',
  purple: '#800080',
};


/* ─────────────────────────  Modern CSS color spaces  ───────────────────── */

function parseModernColor(raw: string): RgbaColor | null {
  // hwb(H W B / a)
  let m = raw.match(/^hwb\(\s*(.+)\)$/);
  if (m) return parseHwb(m[1]);

  // oklab(L a b / a)
  m = raw.match(/^oklab\(\s*(.+)\)$/);
  if (m) return parseOklabArgs(m[1]);

  // oklch(L C H / a)
  m = raw.match(/^oklch\(\s*(.+)\)$/);
  if (m) return parseOklch(m[1]);

  // lab(L a b / a)
  m = raw.match(/^lab\(\s*(.+)\)$/);
  if (m) return parseLab(m[1]);

  // lch(L C H / a)
  m = raw.match(/^lch\(\s*(.+)\)$/);
  if (m) return parseLch(m[1]);

  // color(<space> r g b / a)
  m = raw.match(/^color\(\s*([a-z0-9-]+)\s+(.+)\)$/i);
  if (m) return parseColorSpace(m[1].toLowerCase(), m[2]);

  return null;
}

function splitArgs(s: string): string[] {
  return s.split(/[\s,]+/).map((p) => p.trim()).filter(Boolean);
}

function splitSlash(s: string): { colorParts: string[]; alpha: string | null } {
  const slash = s.split('/');
  const colorParts = splitArgs(slash[0]);
  const alpha = slash.length > 1 ? slash[1].trim() : null;
  return { colorParts, alpha };
}

function parseAlphaArg(v: string | null | undefined): number {
  if (v == null || v === 'none') return 1;
  if (v.endsWith('%')) return clamp01(parseFloat(v) / 100);
  return clamp01(parseFloat(v));
}

function clamp01(n: number): number { return Number.isNaN(n) ? 1 : Math.max(0, Math.min(1, n)); }
function clampByteN(n: number): number { return Math.max(0, Math.min(255, Math.round(n))); }

function num(v: string | undefined, fallback = 0): number {
  if (v == null || v === 'none') return fallback;
  const f = parseFloat(v);
  return Number.isNaN(f) ? fallback : f;
}

function parseHwb(s: string): RgbaColor | null {
  const { colorParts, alpha } = splitSlash(s);
  if (colorParts.length < 3) return null;
  const h = ((num(colorParts[0]) % 360) + 360) % 360;
  let w = num(colorParts[1], 0); if (colorParts[1].endsWith('%')) w = num(colorParts[1]) / 100; else w = clamp01(w / 100);
  let b = num(colorParts[2], 0); if (colorParts[2].endsWith('%')) b = num(colorParts[2]) / 100; else b = clamp01(b / 100);
  w = clamp01(w); b = clamp01(b);
  // hwb -> rgb
  const hn = h / 60; const i = Math.floor(hn); const f = hn - i;
  const p = 0; const q = 1 - f; const t = f; // hwb uses s=100,v=100 hue
  let r1 = 0, g1 = 0, b1 = 0;
  const ii = ((i % 6) + 6) % 6;
  if (ii === 0) [r1, g1, b1] = [1, t, p];
  else if (ii === 1) [r1, g1, b1] = [q, 1, p];
  else if (ii === 2) [r1, g1, b1] = [p, 1, t];
  else if (ii === 3) [r1, g1, b1] = [p, q, 1];
  else if (ii === 4) [r1, g1, b1] = [t, p, 1];
  else [r1, g1, b1] = [1, p, q];
  if (w + b >= 1) { const g = w + b === 0 ? 0 : w / (w + b); return { r: clampByteN(g * 255), g: clampByteN(g * 255), b: clampByteN(g * 255), a: parseAlphaArg(alpha) }; }
  const scale = 1 - w - b;
  return { r: clampByteN((r1 * scale + w) * 255), g: clampByteN((g1 * scale + w) * 255), b: clampByteN((b1 * scale + w) * 255), a: parseAlphaArg(alpha) };
}

function parseOklabArgs(s: string): RgbaColor | null {
  const { colorParts, alpha } = splitSlash(s);
  if (colorParts.length < 3) return null;
  let L = num(colorParts[0], 0); if (colorParts[0].endsWith('%')) L = num(colorParts[0]) / 100;
  const a = num(colorParts[1], 0);
  const b = num(colorParts[2], 0);
  const rgb = oklabToRgb(clamp01(L), a, b);
  return { ...rgb, a: parseAlphaArg(alpha) };
}

function parseOklch(s: string): RgbaColor | null {
  const { colorParts, alpha } = splitSlash(s);
  if (colorParts.length < 3) return null;
  let L = num(colorParts[0], 0); if (colorParts[0].endsWith('%')) L = num(colorParts[0]) / 100;
  let C = num(colorParts[1], 0); if (colorParts[1].endsWith('%')) C = num(colorParts[1]) / 100 * 0.4; // CSS oklch C% = C*0.4
  const H = ((num(colorParts[2], 0) % 360) + 360) % 360;
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const rgb = oklabToRgb(clamp01(L), a, b);
  return { ...rgb, a: parseAlphaArg(alpha) };
}

function oklabToRgb(L: number, a: number, b: number): { r: number; g: number; b: number } {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;
  const rLin = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const gLin = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bLin = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;
  return { r: linToSrgbByte(rLin), g: linToSrgbByte(gLin), b: linToSrgbByte(bLin) };
}

function linToSrgbByte(c: number): number {
  const x = Math.max(0, Math.min(1, c));
  const srgb = x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
  return clampByteN(255 * srgb);
}

function parseLab(s: string): RgbaColor | null {
  const { colorParts, alpha } = splitSlash(s);
  if (colorParts.length < 3) return null;
  let L = num(colorParts[0], 0); if (colorParts[0].endsWith('%')) L = num(colorParts[0]); // lab L% == L
  const a = num(colorParts[1], 0);
  const b = num(colorParts[2], 0);
  const rgb = labToRgb(L, a, b);
  return { ...rgb, a: parseAlphaArg(alpha) };
}

function parseLch(s: string): RgbaColor | null {
  const { colorParts, alpha } = splitSlash(s);
  if (colorParts.length < 3) return null;
  const L = num(colorParts[0], 0);
  let C = num(colorParts[1], 0); if (colorParts[1].endsWith('%')) C = num(colorParts[1]) / 100 * 150; // CSS lch C% = C*150
  const H = ((num(colorParts[2], 0) % 360) + 360) % 360;
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const rgb = labToRgb(L, a, b);
  return { ...rgb, a: parseAlphaArg(alpha) };
}

function labToRgb(L: number, a: number, b: number): { r: number; g: number; b: number } {
  // CSS Lab uses D50 white. Convert Lab -> XYZ(D50) -> linear sRGB(D65).
  const kappa = 24389 / 27;
  const eps = 216 / 24389;
  const fy = (L + 16) / 116;
  const fx = fy + a / 500;
  const fz = fy - b / 200;
  const xr = fx ** 3 > eps ? fx ** 3 : (116 * fx - 16) / kappa;
  const yr = L > kappa * eps ? ((L + 16) / 116) ** 3 : L / kappa;
  const zr = fz ** 3 > eps ? fz ** 3 : (116 * fz - 16) / kappa;
  // D50 reference white
  const Xn = 0.3457 / 0.3585;
  const Yn = 1.0;
  const Zn = (1.0 - 0.3457 - 0.3585) / 0.3585;
  const X = xr * Xn;
  const Y = yr * Yn;
  const Z = zr * Zn;
  // Bradford D50 -> D65
  const x = 0.9554734 * X + -0.0230985 * Y + 0.0632593 * Z;
  const y = -0.0283697 * X + 1.0099955 * Y + 0.0210414 * Z;
  const z = 0.0123140 * X + -0.0501767 * Y + 1.3302000 * Z;
  // XYZ(D65) -> linear sRGB
  const rLin = 3.2409699419 * x + -1.5373831776 * y + -0.4986107603 * z;
  const gLin = -0.9692436363 * x + 1.8759675033 * y + 0.0415550574 * z;
  const bLin = 0.0556300797 * x + -0.2039769588 * y + 1.0569715142 * z;
  return { r: linToSrgbByte(rLin), g: linToSrgbByte(gLin), b: linToSrgbByte(bLin) };
}

function parseColorSpace(space: string, rest: string): RgbaColor | null {
  const { colorParts, alpha } = splitSlash(rest);
  if (colorParts.length < 3) return null;
  const a = parseAlphaArg(alpha);
  const R = colorParts[0].endsWith('%') ? num(colorParts[0]) / 100 : num(colorParts[0], 0);
  const G = colorParts[1].endsWith('%') ? num(colorParts[1]) / 100 : num(colorParts[1], 0);
  const B = colorParts[2].endsWith('%') ? num(colorParts[2]) / 100 : num(colorParts[2], 0);
  switch (space) {
    case 'srgb':
      return { r: clampByteN(R * 255), g: clampByteN(G * 255), b: clampByteN(B * 255), a };
    case 'srgb-linear':
      return { r: linToSrgbByte(R), g: linToSrgbByte(G), b: linToSrgbByte(B), a };
    case 'display-p3':
    case 'p3':
      return { ...p3ToSrgb(R, G, B), a };
    case 'a98-rgb':
    case 'adobe-rgb':
      return { ...adobeRgbToSrgb(R, G, B), a };
    case 'rec2020':
    case 'rec.2020':
      return { ...rec2020ToSrgb(R, G, B), a };
    case 'prophoto-rgb':
      return { ...prophotoToSrgb(R, G, B), a };
    case 'xyz':
    case 'xyz-d65':
      return { ...xyzD65ToSrgb(R, G, B), a };
    case 'xyz-d50':
      return { ...xyzD50ToSrgb(R, G, B), a };
    default:
      // Unknown space: best-effort treat as srgb.
      return { r: clampByteN(R * 255), g: clampByteN(G * 255), b: clampByteN(B * 255), a };
  }
}

function p3ToSrgb(r: number, g: number, b: number): { r: number; g: number; b: number } {
  // display-p3 uses sRGB transfer; convert linear P3 -> linear sRGB.
  const rl = srgbToLin(r); const gl = srgbToLin(g); const bl = srgbToLin(b);
  const x = 0.8224621 * rl + 0.1775379 * gl + 0.0;
  const y = 0.0331942 * rl + 0.9668058 * gl + 0.0;
  const z = 0.0170826 * rl + 0.0723974 * gl + 0.9105199 * bl;
  return { r: linToSrgbByte(3.2409699419 * x + -1.5373831776 * y + -0.4986107603 * z),
    g: linToSrgbByte(-0.9692436363 * x + 1.8759675033 * y + 0.0415550574 * z),
    b: linToSrgbByte(0.0556300797 * x + -0.2039769588 * y + 1.0569715142 * z) };
}

function adobeRgbToSrgb(r: number, g: number, b: number): { r: number; g: number; b: number } {
  const rl = Math.pow(r, 256 / 563); const gl = Math.pow(g, 256 / 563); const bl = Math.pow(b, 256 / 563);
  const x = 0.5767309 * rl + 0.1855540 * gl + 0.1881852 * bl;
  const y = 0.2973769 * rl + 0.6273491 * gl + 0.0752741 * bl;
  const z = 0.0270343 * rl + 0.0706872 * gl + 0.9911085 * bl;
  return { r: linToSrgbByte(3.2409699419 * x + -1.5373831776 * y + -0.4986107603 * z),
    g: linToSrgbByte(-0.9692436363 * x + 1.8759675033 * y + 0.0415550574 * z),
    b: linToSrgbByte(0.0556300797 * x + -0.2039769588 * y + 1.0569715142 * z) };
}

function rec2020ToSrgb(r: number, g: number, b: number): { r: number; g: number; b: number } {
  const rl = srgbToLin(r); const gl = srgbToLin(g); const bl = srgbToLin(b);
  const x = 0.6369580 * rl + 0.1446169 * gl + 0.1688810 * bl;
  const y = 0.2627002 * rl + 0.6779981 * gl + 0.0593017 * bl;
  const z = 0.0000000 * rl + 0.0280727 * gl + 1.0609851 * bl;
  return { r: linToSrgbByte(3.2409699419 * x + -1.5373831776 * y + -0.4986107603 * z),
    g: linToSrgbByte(-0.9692436363 * x + 1.8759675033 * y + 0.0415550574 * z),
    b: linToSrgbByte(0.0556300797 * x + -0.2039769588 * y + 1.0569715142 * z) };
}

function prophotoToSrgb(r: number, g: number, b: number): { r: number; g: number; b: number } {
  const rl = Math.pow(r, 1.8); const gl = Math.pow(g, 1.8); const bl = Math.pow(b, 1.8);
  const x = 0.7976749 * rl + 0.1351917 * gl + 0.0313534 * bl;
  const y = 0.2880402 * rl + 0.7118741 * gl + 0.0000857 * bl;
  const z = 0.0 * rl + 0.0000000 * gl + 0.8252100 * bl;
  return { r: linToSrgbByte(3.2409699419 * x + -1.5373831776 * y + -0.4986107603 * z),
    g: linToSrgbByte(-0.9692436363 * x + 1.8759675033 * y + 0.0415550574 * z),
    b: linToSrgbByte(0.0556300797 * x + -0.2039769588 * y + 1.0569715142 * z) };
}

function xyzD65ToSrgb(X: number, Y: number, Z: number): { r: number; g: number; b: number } {
  return { r: linToSrgbByte(3.2409699419 * X + -1.5373831776 * Y + -0.4986107603 * Z),
    g: linToSrgbByte(-0.9692436363 * X + 1.8759675033 * Y + 0.0415550574 * Z),
    b: linToSrgbByte(0.0556300797 * X + -0.2039769588 * Y + 1.0569715142 * Z) };
}

function xyzD50ToSrgb(X: number, Y: number, Z: number): { r: number; g: number; b: number } {
  const x = 0.9554734 * X + -0.0230985 * Y + 0.0632593 * Z;
  const y = -0.0283697 * X + 1.0099955 * Y + 0.0210414 * Z;
  const z = 0.0123140 * X + -0.0501767 * Y + 1.3302000 * Z;
  return xyzD65ToSrgb(x, y, z);
}

function srgbToLin(channel: number): number {
  const c = Math.max(0, Math.min(1, channel));
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
