// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Martin

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const helper = readFileSync(new URL('../public/host-theme.js', import.meta.url), 'utf8');

function loadHostTheme(values = new Map()) {
  const properties = new Map();
  const pageStyle = {
    setProperty(name, value) { properties.set(name, value); },
    removeProperty(name) { properties.delete(name); },
  };
  const host = {
    document: { body: {} },
    getComputedStyle(element) {
      assert.equal(element, host.document.body);
      return { getPropertyValue: (name) => values.get(name) ?? '' };
    },
  };
  const window = { document: { documentElement: { style: pageStyle } }, parent: host };
  vm.runInNewContext(helper, { window });
  return { window, properties, values };
}

test('host theme tokens are mirrored into the iframe document', () => {
  const values = new Map([
    ['--dsw-alias-bg-base', 'rgb(21, 21, 23)'],
    ['--dsw-alias-bg-layer-1', 'rgb(35, 35, 36)'],
    ['--dsw-alias-border-l2', 'rgba(255, 255, 255, 0.12)'],
    ['--dsw-alias-label-primary', 'rgb(249, 250, 251)'],
    ['--dsw-alias-link', 'rgb(122, 170, 255)'],
  ]);
  const { window, properties } = loadHostTheme(values);

  assert.equal(window.DshHostTheme.sync(), true);
  assert.equal(properties.get('--dsw-alias-bg-base'), 'rgb(21, 21, 23)');
  assert.equal(properties.get('--dsw-alias-label-primary'), 'rgb(249, 250, 251)');
  assert.equal(properties.get('--dsw-alias-link'), 'rgb(122, 170, 255)');
});

test('missing host tokens fall back to page theme values', () => {
  const { window, properties, values } = loadHostTheme(new Map([['--dsw-alias-bg-base', '#fff']]));
  assert.equal(window.DshHostTheme.sync(), true);
  assert.equal(properties.get('--dsw-alias-bg-base'), '#fff');
  assert.equal(properties.has('--dsw-alias-link'), false);

  values.clear();
  assert.equal(window.DshHostTheme.sync(), false);
  assert.equal(properties.has('--dsw-alias-bg-base'), false);
});

test('standalone and inaccessible hosts leave page styles untouched', () => {
  const { window, properties } = loadHostTheme();
  properties.set('--dsw-alias-bg-base', 'keep');
  window.parent = window;
  assert.equal(window.DshHostTheme.sync(), false);
  assert.equal(properties.get('--dsw-alias-bg-base'), 'keep');

  window.parent = {};
  Object.defineProperty(window.parent, 'getComputedStyle', {
    get() { throw new Error('blocked'); },
  });
  assert.equal(window.DshHostTheme.sync(), false);
  assert.equal(properties.get('--dsw-alias-bg-base'), 'keep');
});

test('panel colors consume the host token names with standalone fallbacks', () => {
  const css = readFileSync(new URL('../public/mail.css', import.meta.url), 'utf8');
  assert.match(css, /--bg:var\(--dsw-alias-bg-base,var\(--fallback-bg\)\)/);
  assert.match(css, /--surface:var\(--dsw-alias-bg-layer-1,var\(--fallback-surface\)\)/);
  assert.match(css, /--line:var\(--dsw-alias-border-l2,var\(--fallback-line\)\)/);
  assert.match(css, /--ink:var\(--dsw-alias-label-primary,var\(--fallback-ink\)\)/);
});
