// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Martin

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const source = readFileSync(new URL('public/i18n.js', root), 'utf8');
const sandbox = {
  URLSearchParams,
  navigator: { languages: ['en-US'], language: 'en-US' },
  location: { search: '' },
  console,
};
vm.runInNewContext(source, sandbox);
const i18n = sandbox.MailI18n;

test('the panel dictionary is exposed for both languages', () => {
  assert.ok(i18n);
  assert.deepEqual(Object.keys(i18n.dictionaries).sort(), ['en', 'zh']);
  const en = Object.keys(i18n.dictionaries.en).sort();
  const zh = Object.keys(i18n.dictionaries.zh).sort();
  assert.deepEqual(zh, en);
  assert.equal(i18n.translate('zh', 'list.summaryMore', { total: 3, loaded: 1 }), '共 3 封 · 已加载 1，继续下滑加载');
  assert.equal(i18n.translate('en', 'list.summaryMore', { total: 3, loaded: 1 }), '3 messages · 1 loaded, scroll for more');
  assert.equal(i18n.normalizeLang('zh-CN'), 'zh');
  assert.equal(i18n.normalizeLang('fr-FR'), 'en');
});

test('every data-i18n key in the panel HTML exists', () => {
  const html = readFileSync(new URL('public/index.html', root), 'utf8');
  const keys = [...html.matchAll(/data-i18n(?:-placeholder|-title|-aria-label)?="([^"]+)"/g)].map((match) => match[1]);
  assert.ok(keys.length > 30);
  for (const key of keys) {
    assert.ok(key in i18n.dictionaries.en, `missing en string: ${key}`);
    assert.ok(key in i18n.dictionaries.zh, `missing zh string: ${key}`);
  }
});

test('every static t() key in mail.js exists', () => {
  const mail = readFileSync(new URL('public/mail.js', root), 'utf8');
  const keys = [...mail.matchAll(/\bt\('([^']+)'/g)].map((match) => match[1]);
  assert.ok(keys.length > 30);
  for (const key of keys) {
    assert.ok(key in i18n.dictionaries.en, `missing en string: ${key}`);
    assert.ok(key in i18n.dictionaries.zh, `missing zh string: ${key}`);
  }
});

test('the panel uses its own dialogs instead of browser chrome', () => {
  const mail = readFileSync(new URL('public/mail.js', root), 'utf8');
  const html = readFileSync(new URL('public/index.html', root), 'utf8');
  assert.doesNotMatch(mail, /window\.(alert|confirm|prompt)\s*\(/);
  assert.doesNotMatch(mail, /document\.(alert|confirm|prompt)\s*\(/);
  assert.doesNotMatch(html, /<select[\s>]/i);
  assert.match(mail, /function openDialog/);
});
