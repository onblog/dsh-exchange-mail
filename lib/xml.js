// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Martin

// Minimal XML helpers: EWS responses only need elements, attributes and text, so we avoid dependencies.
// Namespace prefixes are stripped while parsing so callers can match on local names.
const NAMED_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function decodeEntities(text) {
  return text.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (match, body) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X' ? Number.parseInt(body.slice(2), 16) : Number.parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return NAMED_ENTITIES[body] ?? match;
  });
}

function localName(name) {
  const index = name.indexOf(':');
  return index === -1 ? name : name.slice(index + 1);
}

function parseAttributes(source) {
  const attributes = {};
  const pattern = /([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g;
  let match;
  while ((match = pattern.exec(source))) {
    const value = match[3] !== undefined ? match[3] : match[4];
    attributes[localName(match[1])] = decodeEntities(value);
  }
  return attributes;
}

function parseXml(source) {
  const text = String(source ?? '').replace(/^\uFEFF/, '');
  const root = { name: '#document', attrs: {}, children: [], text: '' };
  const stack = [root];
  let index = 0;

  const appendText = (value) => {
    if (!value) return;
    const current = stack[stack.length - 1];
    current.text += decodeEntities(value);
  };

  while (index < text.length) {
    const next = text.indexOf('<', index);
    if (next === -1) {
      appendText(text.slice(index));
      break;
    }
    if (next > index) appendText(text.slice(index, next));

    if (text.startsWith('<!--', next)) {
      const end = text.indexOf('-->', next + 4);
      index = end === -1 ? text.length : end + 3;
      continue;
    }
    if (text.startsWith('<![CDATA[', next)) {
      const end = text.indexOf(']]>', next + 9);
      const endIndex = end === -1 ? text.length : end;
      stack[stack.length - 1].text += text.slice(next + 9, endIndex);
      index = end === -1 ? text.length : end + 3;
      continue;
    }
    if (text.startsWith('<?', next)) {
      const end = text.indexOf('?>', next + 2);
      index = end === -1 ? text.length : end + 2;
      continue;
    }
    if (text.startsWith('<!', next)) {
      const end = text.indexOf('>', next + 2);
      index = end === -1 ? text.length : end + 1;
      continue;
    }

    const end = text.indexOf('>', next + 1);
    if (end === -1) {
      appendText(text.slice(next));
      break;
    }
    let tag = text.slice(next + 1, end).trim();
    index = end + 1;

    if (tag.startsWith('/')) {
      if (stack.length > 1) stack.pop();
      continue;
    }

    const selfClosing = tag.endsWith('/');
    if (selfClosing) tag = tag.slice(0, -1).trim();
    const spaceIndex = tag.search(/\s/);
    const rawName = spaceIndex === -1 ? tag : tag.slice(0, spaceIndex);
    const element = {
      name: localName(rawName),
      attrs: spaceIndex === -1 ? {} : parseAttributes(tag.slice(spaceIndex + 1)),
      children: [],
      text: '',
    };
    stack[stack.length - 1].children.push(element);
    if (!selfClosing) stack.push(element);
  }

  return root;
}

function child(node, name) {
  if (!node) return null;
  return node.children.find((item) => item.name === name) ?? null;
}

function children(node, name) {
  if (!node) return [];
  return node.children.filter((item) => !name || item.name === name);
}

function path(node, ...names) {
  let current = node;
  for (const name of names) {
    current = child(current, name);
    if (!current) return null;
  }
  return current;
}

function textOf(node) {
  return node ? node.text.trim() : '';
}

// EWS reports problems as a SOAP Fault; surface its reason as a readable error.
function faultOf(document) {
  const fault = path(document, 'Envelope', 'Body', 'Fault');
  if (!fault) return '';
  const reason = textOf(path(fault, 'Reason', 'Text')) || textOf(child(fault, 'faultstring')) || textOf(child(fault, 'detail'));
  return reason;
}

export { escapeXml, parseXml, child, children, path, textOf, faultOf, decodeEntities };
