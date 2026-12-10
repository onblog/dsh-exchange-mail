#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Martin

// dsh-exchange-mail CLI: read and send mail from a terminal, for agents and humans.
// Credentials come from the plugin configuration file or EXCHANGE_MAIL_* env vars.
import { readFile, writeFile } from 'node:fs/promises';
import * as config from '../lib/config.js';
import { CLI_LANGUAGES, cliError, cliText, cliUsage, detectLanguage } from '../lib/cli-i18n.js';
import { MailError } from '../lib/errors.js';
import { ExchangeClient } from '../lib/ews.js';

const VERSION = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')).version;
const active = { lang: detectLanguage(), json: false };

function parseArgs(argv) {
  const options = {};
  const positional = [];
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === '-h') {
      options.help = true;
      continue;
    }
    if (token === '-v') {
      options.version = true;
      continue;
    }
    if (token === '--') {
      positional.push(...argv.slice(index + 1));
      break;
    }
    if (!token.startsWith('--')) {
      positional.push(token);
      continue;
    }
    const equals = token.indexOf('=');
    if (equals > 2) {
      options[token.slice(2, equals)] = token.slice(equals + 1);
      continue;
    }
    const name = token.slice(2);
    const next = argv[index + 1];
    if (next === undefined || next.startsWith('--')) {
      options[name] = true;
    } else {
      options[name] = next;
      index += 1;
    }
  }
  return { command: positional[0] || '', options };
}

function readStdin() {
  return new Promise((resolve, reject) => {
    const chunks = [];
    process.stdin.on('data', (chunk) => chunks.push(chunk));
    process.stdin.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    process.stdin.on('error', reject);
  });
}

function integerOption(value, fallback, minimum, maximum) {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(minimum, Math.min(maximum, parsed));
}

async function client() {
  const account = await config.loadAccount();
  if (!account.configured) {
    throw new MailError('NOT_CONFIGURED', '尚未配置 Exchange 账号');
  }
  return {
    client: new ExchangeClient({
      endpoint: account.endpoint,
      username: account.username,
      password: account.password,
      domain: account.domain,
      insecureTls: account.insecureTls,
    }),
    account,
  };
}

function addresses(value) {
  return String(value || '')
    .split(/[,，;；\s]+/)
    .map((item) => item.trim())
    .filter((item) => item.includes('@'));
}

function htmlToText(html) {
  return String(html || '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<li[^>]*>/gi, '· ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function printJson(payload) {
  process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
}

function printList(result) {
  const lang = active.lang;
  const offset = result.offset ? cliText(lang, 'list.offset', { start: result.offset + 1 }) : '';
  console.log(cliText(lang, 'list.header', { total: result.total, shown: result.items.length, offset }));
  for (const item of result.items) {
    const read = item.isRead ? cliText(lang, 'list.read') : cliText(lang, 'list.unread');
    const clip = item.hasAttachments ? '📎' : '  ';
    const date = String(item.receivedAt || '').replace('T', ' ').slice(0, 16);
    const from = (item.from?.name || item.from?.email || '').slice(0, 18).padEnd(18);
    const subject = (item.subject || cliText(lang, 'read.empty')).slice(0, 46);
    console.log(cliText(lang, 'list.row', { read, clip, date, from, subject, id: item.id }));
  }
}

async function main() {
  const { command, options } = parseArgs(process.argv.slice(2));
  if (options.lang && CLI_LANGUAGES.includes(String(options.lang))) active.lang = String(options.lang);
  active.json = Boolean(options.json);
  const lang = active.lang;

  if (options.version || options.v) {
    console.log(cliText(lang, 'version', { version: VERSION }));
    return;
  }
  if (!command || command === 'help' || options.help || options.h) {
    process.stdout.write(cliUsage(lang));
    return;
  }

  if (command === 'setup') {
    if (options.reset) {
      await config.clearAccount();
      if (active.json) printJson({ ok: true, cleared: true });
      else console.log(cliText(lang, 'setup.cleared'));
      return;
    }
    if (options.password) {
      throw new MailError('INVALID_CONFIG', 'Do not pass --password; use --password-stdin or EXCHANGE_MAIL_PASSWORD');
    }
    let password = String(process.env.EXCHANGE_MAIL_PASSWORD || '');
    if (options['password-stdin']) password = (await readStdin()).trim();
    else if (!password && !process.stdin.isTTY) password = (await readStdin()).trim();
    if (!password) {
      throw new MailError('MISSING_PASSWORD', '缺少密码：用 --password-stdin 从 stdin 读，或设置 EXCHANGE_MAIL_PASSWORD 环境变量');
    }
    const account = config.normalizeAccount({
      endpoint: options.endpoint,
      email: options.email,
      domain: options.domain,
      username: options.username,
      password,
      insecureTls: options['insecure-tls'],
    });
    const problems = config.validateAccount(account);
    if (problems.length) throw new MailError('INVALID_CONFIG', problems.join('；'));
    if (!options['no-test']) {
      const probe = new ExchangeClient({
        endpoint: account.endpoint,
        username: account.username,
        password: account.password,
        domain: account.domain,
        insecureTls: account.insecureTls,
      });
      const folder = await probe.verify();
      if (!active.json) {
        console.log(cliText(lang, 'setup.testOk', { folder: folder.displayName, total: folder.totalCount, unread: folder.unreadCount }));
      }
    }
    const saved = await config.saveAccount(account);
    const info = config.publicAccount(saved);
    if (active.json) printJson({ ok: true, account: info });
    else console.log(cliText(lang, 'setup.saved', { email: info.email || '', path: info.configPath }));
    return;
  }

  if (command === 'config') {
    const account = await config.loadAccount();
    const info = config.publicAccount(account);
    if (active.json) {
      printJson(info);
      return;
    }
    const source = cliText(lang, `source.${info.source || 'none'}`);
    console.log(cliText(lang, 'config.title', { path: info.configPath, source }));
    console.log(cliText(lang, 'config.email', { value: info.email || cliText(lang, 'config.none') }));
    console.log(cliText(lang, 'config.endpoint', { value: info.endpoint || cliText(lang, 'config.none') }));
    console.log(cliText(lang, 'config.account', {
      domain: info.domain || cliText(lang, 'config.none'),
      username: info.username || cliText(lang, 'config.none'),
    }));
    console.log(cliText(lang, 'config.state', { value: info.configured ? cliText(lang, 'config.configured') : cliText(lang, 'config.unconfigured') }));
    return;
  }

  if (command === 'status') {
    const { client: api, account } = await client();
    const folder = await api.verify();
    const payload = { account: config.publicAccount(account), folder };
    if (active.json) printJson(payload);
    else {
      console.log(cliText(lang, 'status.line', {
        email: payload.account.email,
        folder: folder.displayName,
        total: folder.totalCount,
        unread: folder.unreadCount,
      }));
    }
    return;
  }

  if (command === 'list') {
    const { client: api } = await client();
    const result = await api.listMessages({
      folder: String(options.folder || 'inbox'),
      limit: integerOption(options.limit, 20, 1, 100),
      offset: integerOption(options.offset, 0, 0, 100000),
      filter: String(options.filter || 'all'),
      query: String(options.query || ''),
    });
    if (active.json) printJson(result);
    else printList(result);
    return;
  }

  if (command === 'read') {
    const id = options.id;
    if (!id || id === true) throw new MailError('EWS_INVALID', '缺少 --id');
    const { client: api } = await client();
    // Do not inline images into JSON by default: base64 would bloat the output.
    const message = await api.getMessage(String(id), { inlineImages: Boolean(options.inline) });
    if (active.json) {
      printJson(message);
      return;
    }
    console.log(cliText(lang, 'read.subject', { value: message.subject || cliText(lang, 'read.empty') }));
    console.log(cliText(lang, 'read.from', { name: message.from?.name || '', email: message.from?.email || '' }));
    console.log(cliText(lang, 'read.date', { value: message.receivedAt }));
    const cc = message.cc.length ? cliText(lang, 'read.cc', { value: message.cc.map((item) => item.email).join(', ') }) : '';
    console.log(cliText(lang, 'read.to', { to: message.to.map((item) => item.email).join(', '), cc }));
    if (message.attachments.length) {
      console.log(cliText(lang, 'read.attachments', {
        value: message.attachments.map((file) => `${file.name}（${Math.round(file.size / 1024)} KB，${file.id}）`).join('；'),
      }));
    }
    console.log('');
    const body = message.body || '';
    if (options.html) console.log(body);
    else console.log(String(message.bodyType).toUpperCase() === 'HTML' ? htmlToText(body) : body);
    return;
  }

  if (command === 'send') {
    const to = addresses(options.to);
    if (!to.length) throw new MailError('EWS_INVALID', '缺少 --to 收件人');
    const subject = String(options.subject || '');
    if (!subject) throw new MailError('EWS_INVALID', '缺少 --subject 主题');
    let html = '';
    let text = '';
    if (options['html-file']) html = await readFile(String(options['html-file']), 'utf8');
    else if (options.html && options.html !== true) html = String(options.html);
    else if (options.html === true && options.stdin) html = await readStdin();
    else if (options.text && options.text !== true) text = String(options.text);
    else if (options.stdin) text = await readStdin();
    if (!html && !text) throw new MailError('EWS_INVALID', '缺少正文：用 --text / --html / --html-file / --stdin');
    const { client: api } = await client();
    await api.sendMessage({ to, cc: addresses(options.cc), subject, text, html });
    if (active.json) printJson({ ok: true, to, subject });
    else console.log(cliText(lang, 'send.sent', { to: to.join(', '), subject, html: html ? cliText(lang, 'send.html') : '' }));
    return;
  }

  if (command === 'download') {
    const { item, attachment, out } = options;
    if (!item || item === true) throw new MailError('EWS_INVALID', '缺少 --item');
    if (!attachment || attachment === true) throw new MailError('EWS_INVALID', '缺少 --attachment');
    if (!out || out === true) throw new MailError('EWS_INVALID', '缺少 --out');
    const { client: api } = await client();
    const file = await api.getAttachment(String(item), String(attachment));
    await writeFile(String(out), file.content);
    if (active.json) printJson({ ok: true, path: String(out), bytes: file.content.length, contentType: file.contentType });
    else console.log(cliText(lang, 'download.saved', { bytes: file.content.length, path: out, type: file.contentType }));
    return;
  }

  if (command === 'delete') {
    const id = options.id;
    if (!id || id === true) throw new MailError('EWS_INVALID', '缺少 --id');
    const { client: api } = await client();
    await api.deleteMessage(String(id), { hard: Boolean(options.hard) });
    if (active.json) printJson({ ok: true, hard: Boolean(options.hard) });
    else console.log(cliText(lang, options.hard ? 'delete.hard' : 'delete.soft'));
    return;
  }

  if (command === 'mark') {
    const id = options.id;
    if (!id || id === true) throw new MailError('EWS_INVALID', '缺少 --id');
    const { client: api } = await client();
    await api.markRead(String(id), !options.unread);
    if (active.json) printJson({ ok: true, unread: Boolean(options.unread) });
    else console.log(cliText(lang, options.unread ? 'mark.unread' : 'mark.read'));
    return;
  }

  process.stderr.write(`Unknown command: ${command}\n\n${cliUsage(lang)}`);
  process.exitCode = 2;
}

main().catch((error) => {
  const code = error instanceof MailError ? error.code : 'ERROR';
  const message = cliError(active.lang, error);
  if (active.json) {
    process.stderr.write(`${JSON.stringify({ ok: false, error: { code, message: error.message } })}\n`);
  } else {
    process.stderr.write(`${cliText(active.lang, 'error.prefix', { code, message })}\n`);
  }
  process.exitCode = 1;
});
