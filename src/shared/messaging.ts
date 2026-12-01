import type {
  A11yReport,
  ElementTypography,
  HierarchyReport,
} from './types';

/* ──────────────────────────  Toast payload  ───────────────────────────── */

export interface ToastPayload {
  message: string;
  tone?: 'success' | 'error';
  /** Optional emphasis value rendered in mono after the message. */
  value?: string;
}

/* ──────────────────────────  Result wrappers  ─────────────────────────── */

export type InspectAtPointResult =
  | { ok: true; data: ElementTypography }
  | { ok: false; reason: 'unsupported' | 'error'; message?: string };

export type ExtractHierarchyResult =
  | { ok: true; result: HierarchyReport }
  | { ok: false; reason: 'unsupported' | 'error'; message?: string };

export type AnalyzeAccessibilityResult =
  | { ok: true; result: A11yReport }
  | { ok: false; reason: 'error' | 'no-hierarchy'; message?: string };

/* ─────────────────────────  Runtime messages  ─────────────────────────── */

export type RuntimeMsg =
  | { type: 'PING' }
  | { type: 'SHOW_TOAST'; payload: ToastPayload }
  | { type: 'EXTRACT_HIERARCHY'; options?: { minArea?: number } }
  | { type: 'ANALYZE_ACCESSIBILITY' }
  | { type: 'INSPECT_AT_POINT'; x: number; y: number }
  | { type: 'INSPECT_START' }
  | { type: 'INSPECT_STOP' }
  | { type: 'INSPECT_STATUS_QUERY' }
  | { type: 'CLEAR_PINS' };

export type RuntimeReply =
  | { type: 'PONG'; supported: boolean }
  | { type: 'TOAST_ACK' }
  | { type: 'EXTRACT_HIERARCHY_RESULT'; payload: ExtractHierarchyResult }
  | { type: 'ANALYZE_ACCESSIBILITY_RESULT'; payload: AnalyzeAccessibilityResult }
  | { type: 'INSPECT_AT_POINT_RESULT'; payload: InspectAtPointResult }
  | { type: 'INSPECT_STATUS'; active: boolean; pinCount: number }
  | { type: 'CLEAR_PINS_ACK' };

/* ─────────────────────────  Port (live hover)  ────────────────────────── */

export type PortMsg =
  | { type: 'INSPECT_START' }
  | { type: 'INSPECT_STOP' }
  | { type: 'HOVER'; payload: ElementTypography };

/** Port name used for the persistent live-hover stream. */
export const INSPECT_PORT = 'onylogy-type-inspect';

/* ─────────────────────────  Send helpers  ─────────────────────────────── */

export async function sendToActiveTab<T extends RuntimeMsg, R extends RuntimeReply>(
  msg: T,
): Promise<R | { type: 'NO_TAB' } | { type: 'PAGE_UNSUPPORTED' }> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return { type: 'NO_TAB' };
  if (!isInjectablePage(tab.url)) return { type: 'PAGE_UNSUPPORTED' };
  try {
    // `chrome.tabs.sendMessage` can resolve `undefined` (no `sendResponse`),
    // or reject when no content script is listening. Never let `undefined`
    // reach callers that do `'payload' in reply`.
    const reply = (await chrome.tabs.sendMessage(tab.id, msg)) as R | undefined;
    return reply ?? ({ type: 'PAGE_UNSUPPORTED' } as R | { type: 'PAGE_UNSUPPORTED' });
  } catch {
    return { type: 'PAGE_UNSUPPORTED' };
  }
}

const BLOCKED_SCHEMES = [
  'chrome://',
  'chrome-extension://',
  'chrome-untrusted://',
  'about:',
  'devtools:',
  'view-source:',
  'edge://',
  'brave://',
  'vivaldi://',
  'opera://',
];

// Chrome forbids content-script injection on these hosts even over https.
const BLOCKED_HOSTS = [
  'chrome.google.com',
  'chromewebstore.google.com',
  'microsoftedge.microsoft.com',
];

export function isInjectablePage(url: string | undefined): boolean {
  if (!url) return false;
  for (const scheme of BLOCKED_SCHEMES) {
    if (url.startsWith(scheme)) return false;
  }
  if (url.startsWith('file://')) {
    // file:// requires the user's "Allow access to file URLs" toggle; still
    // considered injectable but injection may fail at runtime.
    return true;
  }
  if (!url.startsWith('http://') && !url.startsWith('https://')) return false;
  try {
    const u = new URL(url);
    if (BLOCKED_HOSTS.includes(u.hostname)) return false;
    // Chrome Web Store sub-paths on chrome.google.com are blocked too.
    if (u.hostname === 'chrome.google.com' && u.pathname.startsWith('/webstore')) return false;
  } catch {
    return false;
  }
  return true;
}
