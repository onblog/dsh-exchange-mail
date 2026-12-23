// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Martin

/**
 * DSH colors are CSS custom properties on the Host document, so they do not
 * cross into this same-origin iframe. Mirror the active values onto this
 * document and leave the stylesheet fallbacks in place for standalone use.
 */
(function (global) {
  const TOKENS = [
    '--dsw-alias-bg-base',
    '--dsw-alias-bg-layer-1',
    '--dsw-alias-bg-layer-2',
    '--dsw-alias-bg-overlay',
    '--dsw-alias-border-l1',
    '--dsw-alias-border-l2',
    '--dsw-alias-brand-primary',
    '--dsw-alias-label-primary',
    '--dsw-alias-label-secondary',
    '--dsw-alias-state-error-primary',
    '--dsw-alias-state-idle-primary',
    '--dsw-alias-state-success-primary',
    '--dsw-alias-state-warn-primary',
    '--dsw-alias-link',
    '--dsw-specific-sidebar-fill',
  ];

  function sync(hostWindow = global.parent, doc = global.document) {
    if (!hostWindow || hostWindow === global || !doc) return false;
    let hostStyle;
    try {
      hostStyle = hostWindow.getComputedStyle(hostWindow.document.body);
    } catch {
      return false;
    }
    if (!hostStyle) return false;
    const rootStyle = doc.documentElement.style;
    let found = false;
    for (const token of TOKENS) {
      const value = hostStyle.getPropertyValue(token).trim();
      if (value) {
        rootStyle.setProperty(token, value);
        found = true;
      } else {
        rootStyle.removeProperty(token);
      }
    }
    return found;
  }

  global.DshHostTheme = { sync, tokens: TOKENS };
})(typeof window !== 'undefined' ? window : globalThis);
