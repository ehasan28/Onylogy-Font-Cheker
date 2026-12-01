import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  // Post-process the generated manifest so any `host_permissions` value
  // WXT auto-computed from the content script's `matches` is stripped out.
  // The script is registered at runtime and injected via
  // chrome.scripting.executeScript on the active tab only — `activeTab`
  // alone is sufficient, so we publish with zero host permissions.
  // Without this, the Chrome Web Store flags the listing as "may require
  // in-depth review due to host permission" and delays publication.
  hooks: {
    'build:manifestGenerated': (_wxt, manifest) => {
      delete (manifest as { host_permissions?: unknown }).host_permissions;
    },
  },
  manifest: {
    name: 'Onylogy Font Checker',
    // Chrome Web Store caps the manifest description at 132 characters.
    // Long-form copy lives in the Dashboard listing (see STORE-LISTING.md).
    description:
      'Identify any font on any website. Inspect typography, detect Google Fonts, run readability checks, export design tokens.',
    version: '0.2.1',
    permissions: ['activeTab', 'scripting', 'storage'],
    action: {
      default_title: 'Onylogy Font Checker',
    },
    // MV3 extension-page CSP. `script-src 'self'` (no remote code). Fonts for
    // the popup/overlay UI come from Google Fonts (see PRIVACY.md); `style-src`
    // allows that. On-page overlay CSS is injected by the content script.
    content_security_policy: {
      extension_pages:
        "script-src 'self'; object-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com",
    },
    // Browser-wide keyboard shortcut to toggle inspect mode on the current
    // tab from anywhere. User can remap at chrome://extensions/shortcuts.
    commands: {
      'toggle-inspect': {
        suggested_key: {
          default: 'Alt+Shift+F',
          mac: 'Alt+Shift+F',
          windows: 'Alt+Shift+F',
          linux: 'Alt+Shift+F',
        },
        description: 'Toggle Onylogy Font Checker inspect mode',
      },
    },
  },
  // Chromium-family. `npm run dev` launches this browser with an isolated
  // profile. Brave is Chromium-based and runs MV3 extensions natively.
  webExt: {
    chromiumArgs: ['--user-data-dir=./.wxt/brave-profile'],
    binaries: {
      // Point at your installed Chromium-family browser. Adjust for Chrome
      // ('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),
      // Vivaldi, etc. as needed.
      chrome: '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    },
  },
  vite: () => ({
    css: {
      postcss: './postcss.config.cjs',
    },
  }),
});
