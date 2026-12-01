

export interface VisitOptions {
  minArea?: number;
  visibleOnly?: boolean;
  signal?: AbortSignal;
}

export async function walkVisibleElements(
  root: Document | ShadowRoot,
  onElement: (el: Element) => void,
  options: VisitOptions = {},
): Promise<number> {
  const minArea = options.minArea ?? 64;
  const visibleOnly = options.visibleOnly ?? true;
  let count = 0;
  // Fresh scan — drop cached computed styles from any prior pass.
  clearStyleCache();

  const stack: Array<Element | ShadowRoot | Document> = [root];
  while (stack.length) {
    if (options.signal?.aborted) break;
    const node = stack.pop()!;
    const children =
      node instanceof Document || node instanceof ShadowRoot
        ? Array.from(node.children)
        : Array.from(node.children);
    for (const child of children) {
      if (!(child instanceof Element)) continue;
      if (isExtensionRoot(child)) continue;
      if (visibleOnly && !elementVisible(child, minArea)) continue;
      onElement(child);
      count++;
      if (child.shadowRoot) stack.push(child.shadowRoot);
      stack.push(child);
    }
  }
  return count;
}

export function isExtensionRoot(el: Element): boolean {
  const id = el.id ?? '';
  if (id.startsWith('onylogy-')) return true;
  return !!el.closest('[id^="onylogy-"]');
}

export function elementVisible(el: Element, minArea = 64): boolean {
  const style = getComputedStyleSafe(el);
  if (!style) return false;
  if (style.display === 'none') return false;
  if (style.visibility === 'hidden') return false;
  if (parseFloat(style.opacity || '1') === 0) return false;
  const rect = (el as HTMLElement).getBoundingClientRect?.();
  if (!rect) return false;
  if (rect.width * rect.height < minArea) return false;
  return true;
}

let styleCache = new WeakMap<Element, CSSStyleDeclaration | null>();

export function getComputedStyleSafe(el: Element): CSSStyleDeclaration | null {
  // Cache per element for the duration of a synchronous scan. `getComputedStyle`
  // is expensive; callers (`elementVisible`, `walkEffectiveBackground`, role
  // classification) otherwise re-read the same element repeatedly.
  if (styleCache.has(el)) return styleCache.get(el) ?? null;
  try {
    const s = window.getComputedStyle(el);
    styleCache.set(el, s);
    return s;
  } catch {
    styleCache.set(el, null);
    return null;
  }
}

/** Reset cached styles before re-scanning after DOM/style changes. */
export function clearStyleCache(): void {
  styleCache = new WeakMap();
}

export function elementSelector(el: Element): string {
  if (el.id) return `#${cssEscape(el.id)}`;
  const tag = el.tagName.toLowerCase();
  const cls = (el.getAttribute('class') ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((c) => `.${cssEscape(c)}`)
    .join('');
  return `${tag}${cls}`;
}

function cssEscape(s: string): string {
  if (typeof CSS !== 'undefined' && CSS.escape) return CSS.escape(s);
  return s.replace(/[^a-zA-Z0-9_-]/g, '\\$&');
}

export function nextIdle(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof (globalThis as any).requestIdleCallback === 'function') {
      (globalThis as any).requestIdleCallback(() => resolve(), { timeout: 200 });
    } else {
      setTimeout(resolve, 0);
    }
  });
}
