// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Martin

/**
 * Account store for the Exchange mail plugin.
 *
 * The account lives in `~/.dsh-exchange-mail/config.json` with 0600 permissions.
 * Every field can also be supplied through an `EXCHANGE_MAIL_*` environment
 * variable, which keeps containers and CI from writing credentials to disk.
 * Paths are resolved lazily so a caller can set the environment before use.
 */
import { chmod, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { MailError } from './errors.js';

const CONFIG_FILE = 'config.json';
const CONFIG_VERSION = 1;

const ENV_KEYS = {
  endpoint: 'EXCHANGE_MAIL_ENDPOINT',
  username: 'EXCHANGE_MAIL_USERNAME',
  password: 'EXCHANGE_MAIL_PASSWORD',
  domain: 'EXCHANGE_MAIL_DOMAIN',
  email: 'EXCHANGE_MAIL_EMAIL',
  displayName: 'EXCHANGE_MAIL_DISPLAY_NAME',
  insecureTls: 'EXCHANGE_MAIL_INSECURE_TLS',
};

/** Absolute directory that holds `config.json`; `EXCHANGE_MAIL_HOME` wins. */
export function homeDirectory() {
  return String(process.env.EXCHANGE_MAIL_HOME || '').trim() || join(homedir(), '.dsh-exchange-mail');
}

export function configPath() {
  return join(homeDirectory(), CONFIG_FILE);
}

function env(name) {
  const value = process.env[ENV_KEYS[name]];
  return typeof value === 'string' ? value.trim() : '';
}

function envIsSet(name) {
  return env(name) !== '';
}

function parseBoolean(value) {
  if (value === true) return true;
  const text = String(value ?? '').trim().toLowerCase();
  return text === 'true' || text === '1' || text === 'yes' || text === 'on';
}

/**
 * Accept `DOMAIN\user`, `user@domain` or separate username/domain fields and
 * normalize the pair for the NTLM handshake.
 */
export function normalizeAccount(input = {}) {
  let username = String(input.username ?? '').trim();
  let domain = String(input.domain ?? '').trim();
  if (username.includes('\\')) {
    const index = username.indexOf('\\');
    domain = domain || username.slice(0, index).trim();
    username = username.slice(index + 1).trim();
  } else if (username.includes('@') && !domain) {
    const index = username.lastIndexOf('@');
    domain = username.slice(index + 1).trim();
    username = username.slice(0, index).trim();
  }
  return {
    endpoint: String(input.endpoint ?? '').trim().replace(/\/+$/, ''),
    username,
    password: String(input.password ?? ''),
    domain,
    email: String(input.email ?? '').trim(),
    displayName: String(input.displayName ?? '').trim(),
    insecureTls: parseBoolean(input.insecureTls),
  };
}

export function validateAccount(account) {
  const problems = [];
  if (!account.endpoint) problems.push('EWS 地址不能为空');
  else if (!/^https:\/\/[^\s]+$/i.test(account.endpoint)) problems.push('EWS 地址必须使用 https://');
  if (!account.username) problems.push('用户名不能为空');
  if (!account.domain) problems.push('域名不能为空');
  if (!account.password) problems.push('密码不能为空');
  return problems;
}

async function readStored() {
  const file = configPath();
  let raw;
  try {
    raw = await readFile(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw new MailError('INVALID_CONFIG', `无法读取配置文件 ${file}：${error.message}`, { cause: error });
  }
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (error) {
    throw new MailError('INVALID_CONFIG', `配置文件 ${file} 不是合法 JSON：${error.message}`, { cause: error });
  }
}

async function fileExists(file) {
  try {
    return (await stat(file)).isFile();
  } catch {
    return false;
  }
}

/**
 * Resolve the effective account. Environment variables win so a container can
 * override a stale file; the store fills in the rest. Returns `configured:
 * false` instead of throwing so the UI can show onboarding.
 */
export async function loadAccount() {
  const stored = await readStored();
  const merged = normalizeAccount({
    endpoint: env('endpoint') || stored.endpoint,
    username: env('username') || stored.username,
    password: env('password') || stored.password,
    domain: env('domain') || stored.domain,
    email: env('email') || stored.email,
    displayName: env('displayName') || stored.displayName,
    insecureTls: envIsSet('insecureTls') ? env('insecureTls') : stored.insecureTls,
  });
  const problems = validateAccount(merged);
  const fromEnvironment = Object.keys(ENV_KEYS).some((name) => envIsSet(name));
  const fromFile = await fileExists(configPath());
  const source = fromEnvironment ? 'environment' : fromFile ? 'file' : 'none';
  return { ...merged, configured: problems.length === 0, problems, source };
}

export async function saveAccount(input) {
  const account = normalizeAccount(input);
  const problems = validateAccount(account);
  if (problems.length) throw new MailError('INVALID_CONFIG', problems.join('；'));
  const directory = homeDirectory();
  const file = configPath();
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const payload = {
    configVersion: CONFIG_VERSION,
    endpoint: account.endpoint,
    username: account.username,
    password: account.password,
    domain: account.domain,
    email: account.email,
    displayName: account.displayName,
    insecureTls: account.insecureTls,
    updatedAt: new Date().toISOString(),
  };
  const temporary = `${file}.tmp-${process.pid}-${Date.now()}`;
  await writeFile(temporary, `${JSON.stringify(payload, null, 2)}\n`, { mode: 0o600 });
  await chmod(temporary, 0o600).catch(() => {});
  await rename(temporary, file);
  await chmod(file, 0o600).catch(() => {});
  return loadAccount();
}

export async function clearAccount() {
  await rm(configPath(), { force: true });
}

/** Never expose the password; masked values are for display only. */
export function publicAccount(account) {
  const email = account.email || '';
  const maskedEmail = email
    ? email.replace(/^([^@]{1,2})[^@]*(@.*)$/, (_, head, tail) => `${head}***${tail}`)
    : '';
  return {
    configured: Boolean(account.configured),
    email,
    maskedEmail,
    displayName: account.displayName || email.split('@')[0] || account.username,
    domain: account.domain,
    endpoint: account.endpoint,
    username: account.username || '',
    usernameHint: account.username ? `${account.username.slice(0, 2)}***` : '',
    insecureTls: Boolean(account.insecureTls),
    hasPassword: Boolean(account.password),
    configPath: configPath(),
    source: account.source || 'none',
    problems: Array.isArray(account.problems) ? account.problems : [],
  };
}

export { CONFIG_VERSION, ENV_KEYS };
