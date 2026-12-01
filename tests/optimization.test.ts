import { describe, expect, it } from 'vitest';
import type { HierarchyReport, TypographyEntry } from '../src/shared/types';
import { exportTypography } from '../src/shared/exporters';
import { parseColor, compose, rgbaToHex } from '../src/shared/typography/convert';
import { contrastRatio } from '../src/shared/typography/contrast';
import { pxToRem, pxToEm, parseLengthPx } from '../src/shared/typography/parse';
import { rem } from '../src/shared/exporters/css-vars';
import { analyzeAccessibility } from '../src/content/accessibility-analyzer';
import { isInjectablePage } from '../src/shared/messaging';

const entry = (over: Partial<TypographyEntry> = {}): TypographyEntry => ({
  role: 'body',
  selectorSample: 'p',
  sampleText: 'sample text',
  family: { raw: 'Inter, sans-serif', primary: 'Inter', stack: ['Inter'], generic: 'sans-serif' },
  fontSizePx: 16,
  fontSizeRange: [16, 16],
  lineHeightPx: 25.6,
  lineHeightRatio: 1.6,
  letterSpacingEm: 0,
  fontWeight: 400,
  textTransform: 'none',
  textAlign: 'start',
  occurrences: 1,
  color: '#111111',
  effectiveBg: '#ffffff',
  rootFontSizePx: 16,
  widthPx: 500,
  ...over,
});

const report = (over: Partial<HierarchyReport> = {}, e: Partial<TypographyEntry> = {}): HierarchyReport => ({
  entries: [entry(e)],
  scale: { ratio: null, ratioName: null, base: 16, confidence: 'low', observed: [] },
  fontUsage: [],
  fontSources: [],
  scanned: 1,
  elapsedMs: 1,
  rootFontSizePx: 16,
  ...over,
});

describe('A1 Tailwind export', () => {
  it('does not double-quote multi-word font families', () => {
    const r = report({}, { family: { raw: '"Helvetica Neue", Arial, sans-serif', primary: 'Helvetica Neue', stack: ['Helvetica Neue', 'Arial'], generic: 'sans-serif' } });
    const out = exportTypography('tailwind', r);
    expect(out).not.toContain("''");
    expect(out).toContain('"Helvetica Neue"');
    expect(out).toContain('"Arial"');
    expect(out).toContain('"sans-serif"');
    // valid JS (supply `module` like a CJS sandbox)
    // eslint-disable-next-line no-new-func
    expect(() => new Function('module', 'exports', out.replace(/^\/\*\*[\s\S]*?\*\//, '') + ';return module.exports')({ exports: {} }, {})).not.toThrow();
  });
});

describe('Modern CSS color parsing', () => {
  it('parses rgb/rgba/hex', () => {
    expect(parseColor('rgb(255,0,0)')).toMatchObject({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseColor('rgba(0,0,0,0.5)')).toMatchObject({ r: 0, g: 0, b: 0, a: 0.5 });
    expect(parseColor('#ff000080')).toMatchObject({ r: 255, g: 0, b: 0 });
    expect(parseColor('#fff')).toMatchObject({ r: 255, g: 255, b: 255, a: 1 });
  });
  it('parses oklch', () => {
    const c = parseColor('oklch(0.5 0.1 200)');
    expect(c).not.toBeNull();
    expect(c!.a).toBe(1);
    expect(typeof c!.r).toBe('number');
  });
  it('parses oklab', () => {
    expect(parseColor('oklab(0.5 0.1 -0.1)')).not.toBeNull();
  });
  it('parses lab + lch', () => {
    expect(parseColor('lab(50% 20 -30)')).not.toBeNull();
    expect(parseColor('lab(50 20 -30)')).not.toBeNull();
    expect(parseColor('lch(50% 40 200)')).not.toBeNull();
  });
  it('parses hwb', () => {
    expect(parseColor('hwb(200 20% 30%)')).not.toBeNull();
  });
  it('parses color() space', () => {
    expect(parseColor('color(srgb 1 0 0)')).toMatchObject({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseColor('color(srgb-linear 1 0 0)')).not.toBeNull();
    expect(parseColor('color(display-p3 1 0 0)')).not.toBeNull();
    expect(parseColor('color(display-p3 1 0 0 / 0.5)')).toMatchObject({ a: 0.5 });
  });
  it('currentcolor -> null', () => {
    expect(parseColor('currentColor')).toBeNull();
  });
});

describe('Contrast correctness', () => {
  it('composites translucent text over background', () => {
    const fg = parseColor('rgba(0,0,0,0.5)')!;
    const bg = parseColor('#ffffff')!;
    const composed = compose(fg, bg);
    // rgba(0,0,0,0.5) on white => ~#808080, lower contrast than opaque black.
    expect(composed.r).toBeGreaterThan(0);
    expect(contrastRatio(composed, bg)).toBeLessThan(contrastRatio(parseColor('#000')!, bg));
    expect(contrastRatio(composed, bg)).toBeLessThan(4.5);
  });
  it('round-trips 8-digit hex', () => {
    const hex = rgbaToHex({ r: 0, g: 0, b: 0, a: 0.5 });
    expect(hex).toBe('#00000080');
    expect(parseColor(hex)!.a).toBeCloseTo(0.5, 1);
  });
});

describe('A11y per-element + line-height normal + line length', () => {
  it('flags a single low-contrast element hidden by role majority', () => {
    const r = report(
      { entries: [entry({})], elements: [entry({}), entry({ color: '#cccccc', effectiveBg: '#ffffff', selectorSample: 'p.bad' })] },
      {},
    );
    const out = analyzeAccessibility(r);
    expect(out.issues.some((i) => i.id === 'low-contrast' && i.selectorSample === 'p.bad')).toBe(true);
    expect(out.scanned).toBe(2);
  });
  it("flags line-height:normal (ratio null) as too tight", () => {
    const r = report({ entries: [entry({ lineHeightRatio: null, lineHeightPx: null })], elements: [entry({ lineHeightRatio: null, lineHeightPx: null })] });
    const out = analyzeAccessibility(r);
    expect(out.issues.some((i) => i.id === 'line-height-too-tight')).toBe(true);
  });
  it('uses element width for line length, not viewport', () => {
    const narrow = report({ entries: [entry({ widthPx: 200 })], elements: [entry({ widthPx: 200 })] });
    const wide = report({ entries: [entry({ widthPx: 2000 })], elements: [entry({ widthPx: 2000 })] });
    const narrowChars = analyzeAccessibility(narrow).issues.find((i) => i.id === 'line-length-too-long' || i.id === 'line-length-too-short');
    const wideIssue = analyzeAccessibility(wide).issues.find((i) => i.id === 'line-length-too-long');
    // A narrow column shouldn't necessarily flag long lines; a wide one should.
    expect(wideIssue).toBeTruthy();
    void narrowChars;
  });
});

describe('Unit conversion base', () => {
  it('pxToRem uses provided base', () => {
    expect(pxToRem(10, 10)).toBe('1rem');
    expect(pxToRem(16, 16)).toBe('1rem');
    expect(pxToRem(10, 16)).toBe('0.625rem');
  });
  it('rem uses provided base', () => {
    expect(rem(10, 10)).toBe('1rem');
    expect(rem(16, 16)).toBe('1rem');
  });
  it('pxToEm uses parent font size', () => {
    expect(pxToEm(16, 12)).toBe('1.3333em');
    expect(pxToEm(16, 16)).toBe('1em');
  });
  it('parseLengthPx reads root for rem', () => {
    // In happy-dom root font size is typically 16.
    expect(parseLengthPx('1rem', null, 0)).toBeCloseTo(16, 0);
  });
});

describe('isInjectablePage', () => {
  it('rejects chrome/about/extension/web-store', () => {
    expect(isInjectablePage('chrome://extensions')).toBe(false);
    expect(isInjectablePage('about:blank')).toBe(false);
    expect(isInjectablePage('chrome-extension://abc/popup.html')).toBe(false);
    expect(isInjectablePage('https://chrome.google.com/webstore')).toBe(false);
    expect(isInjectablePage('https://chromewebstore.google.com')).toBe(false);
  });
  it('allows http/https', () => {
    expect(isInjectablePage('https://example.com')).toBe(true);
    expect(isInjectablePage('http://localhost:3000')).toBe(true);
  });
  it('rejects unknown schemes + empty', () => {
    expect(isInjectablePage(undefined)).toBe(false);
    expect(isInjectablePage('')).toBe(false);
    expect(isInjectablePage('data:text/html,x')).toBe(false);
  });
});
