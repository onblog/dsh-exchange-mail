// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Martin

/**
 * CLI dictionary. The CLI follows `--lang`, then DSH_LANGUAGE, LC_ALL, LANG;
 * Chinese only when the resolved locale starts with `zh`, English otherwise.
 */
const MESSAGES = {
  en: {
    'usage': `dsh-exchange-mail · Exchange mail CLI

Usage: node mail.mjs <command> [options]

The account is read from the plugin configuration (~/.dsh-exchange-mail/config.json).
EXCHANGE_MAIL_ENDPOINT / USERNAME / PASSWORD / DOMAIN / EMAIL override it.

Commands:
  setup                            Create or update the account (verify, then save)
      --endpoint https://mail.company.com/EWS/Exchange.asmx
      --email you@company.com --domain COMPANY --username you
      --password-stdin             Read the password from stdin (or EXCHANGE_MAIL_PASSWORD)
      --no-test                    Save without verifying the connection
      --insecure-tls               Skip certificate verification
      --reset                      Remove the saved account
  config                           Show the current account (never the password)
  status                           Show the account and inbox counters
  list                             List messages
      --folder inbox|sentitems|drafts|deleteditems   default inbox
      --limit 20 --offset 0                          pagination, default 20
      --filter all|unread|attach                     default all
      --query keyword                                search subject and sender
  read --id <message-id>           Read one message (plain text by default)
      --html                                         print the HTML source
      --inline                                       inline cid: images as data: URLs
  send                             Send a message
      --to a@x,b@y [--cc ...]  --subject subject
      --text body | --html fragment | --html-file file | --stdin
  download                         Download an attachment
      --item <message-id> --attachment <attachment-id> --out path
  mark --id <message-id> [--unread]  Mark read or unread
  delete --id <message-id> [--hard]  Move to Deleted Items, or delete permanently

Common options:
  --json                           Machine-readable JSON output
  --lang zh|en                     Force the CLI language (default: LANG)

Examples:
  node mail.mjs list --filter unread --limit 10
  node mail.mjs read --id AAMkAGI...
  node mail.mjs setup --endpoint https://mail.company.com/EWS/Exchange.asmx \\
      --email you@company.com --domain COMPANY --username you --password-stdin
  node mail.mjs send --to someone@example.com --subject Test --text "Hello"
  node mail.mjs download --item AAMk... --attachment AAMk... --out ./a.docx
`,
    'version': 'dsh-exchange-mail {version}',
    'setup.saved': 'Saved account {email} in {path}',
    'setup.cleared': 'Removed the saved account configuration',
    'setup.testOk': 'Connected: {folder}, {total} messages, {unread} unread',
    'config.title': 'Configuration: {path} (source: {source})',
    'config.email': 'Email: {value}',
    'config.endpoint': 'EWS: {value}',
    'config.account': 'Domain: {domain}    Username: {username}',
    'config.state': 'Status: {value}',
    'config.configured': 'configured',
    'config.unconfigured': 'not configured',
    'config.none': '(not set)',
    'source.file': 'file',
    'source.environment': 'environment variables',
    'source.none': 'none',
    'status.line': '{email} · {folder}, {total} messages ({unread} unread)',
    'list.header': '{total} messages, showing {shown}{offset}',
    'list.offset': ' (starting at {start})',
    'list.row': '{read} {clip} {date}  {from}  {subject}  {id}',
    'list.unread': 'unread',
    'list.read': '  read',
    'read.subject': 'Subject: {value}',
    'read.from': 'From: {name} <{email}>',
    'read.date': 'Date: {value}',
    'read.to': 'To: {to}{cc}',
    'read.cc': '; Cc: {value}',
    'read.attachments': 'Attachments: {value}',
    'read.empty': '(no subject)',
    'send.sent': 'Sent to {to}{html}: {subject}',
    'send.html': ' (HTML body)',
    'download.saved': 'Saved {bytes} bytes to {path} ({type})',
    'delete.soft': 'Moved to Deleted Items',
    'delete.hard': 'Deleted permanently',
    'mark.read': 'Marked read',
    'mark.unread': 'Marked unread',
    'error.prefix': 'dsh-exchange-mail failed [{code}]: {message}',
    'error.NOT_CONFIGURED': 'No account configured. Run setup first, or complete the panel wizard.',
    'error.EWS_CREDENTIALS': 'Exchange rejected these credentials. Check the account and password.',
    'error.EWS_TIMEOUT': 'Connecting to Exchange timed out.',
    'error.EWS_UNREACHABLE': 'The EWS endpoint could not be reached. Check the URL, network and certificate.',
    'error.EWS_INVALID': 'The request is incomplete or invalid.',
    'error.INVALID_CONFIG': 'The account configuration is incomplete.',
    'error.MISSING_PASSWORD': 'Missing password. Use --password-stdin or EXCHANGE_MAIL_PASSWORD.',
    'error.EWS_FAULT': 'Exchange rejected the request: {message}',
    'error.EWS_AUTH': 'Exchange did not accept NTLM authentication.',
    'error.EWS_HTTP': 'Exchange returned an error status.',
    'error.INTERNAL': 'Internal error.',
    'error.fallback': 'Unexpected error.',
  },
  zh: {
    'usage': `dsh-exchange-mail · Exchange 邮件 CLI

用法：node mail.mjs <命令> [选项]

账号优先读取插件保存的配置（~/.dsh-exchange-mail/config.json），
也可以用 EXCHANGE_MAIL_ENDPOINT / USERNAME / PASSWORD / DOMAIN / EMAIL 环境变量覆盖。

命令：
  setup                           初始化/修改账号（先验证再保存）
      --endpoint https://mail.company.com/EWS/Exchange.asmx
      --email you@company.com --domain COMPANY --username you
      --password-stdin            从 stdin 读密码（也读 EXCHANGE_MAIL_PASSWORD）
      --no-test                   只保存，不验证连接
      --insecure-tls              跳过证书校验
      --reset                     清除已保存的账号
  config                          查看当前账号配置（不显示密码）
  status                          查看账号与收件箱概况
  list                            列出邮件
      --folder inbox|sentitems|drafts|deleteditems   默认 inbox
      --limit 20 --offset 0                           分页，默认 20 条
      --filter all|unread|attach                      默认 all
      --query 关键词                                  按主题/发件人搜索
  read --id <邮件ID>              读一封邮件（默认输出纯文本正文）
      --html                                          输出正文 HTML 源码
      --inline                                        把正文内嵌图片转成 data: 一并输出
  send                            发邮件
      --to a@x,b@y [--cc ...]  --subject 标题
      --text 正文 | --html 正文片段 | --html-file 文件 | --stdin
  download                        下载附件
      --item <邮件ID> --attachment <附件ID> --out 文件路径
  mark --id <邮件ID> [--unread]   标记已读/未读
  delete --id <邮件ID> [--hard]   删除；默认移入「已删除」，--hard 彻底删除

通用选项：
  --json                          输出 JSON，便于程序处理
  --lang zh|en                    强制 CLI 语言（默认跟随 LANG）

示例：
  node mail.mjs list --filter unread --limit 10
  node mail.mjs read --id AAMkAGI...
  node mail.mjs setup --endpoint https://mail.company.com/EWS/Exchange.asmx \\
      --email you@company.com --domain COMPANY --username you --password-stdin
  node mail.mjs send --to someone@example.com --subject 测试 --text 你好
  node mail.mjs download --item AAMk... --attachment AAMk... --out ./a.docx
`,
    'version': 'dsh-exchange-mail {version}',
    'setup.saved': '已保存账号 {email}，配置文件 {path}',
    'setup.cleared': '已清除账号配置',
    'setup.testOk': '连接成功：{folder} {total} 封，未读 {unread} 封',
    'config.title': '配置文件：{path}（来源：{source}）',
    'config.email': '邮箱：{value}',
    'config.endpoint': 'EWS：{value}',
    'config.account': '域名：{domain}　用户名：{username}',
    'config.state': '状态：{value}',
    'config.configured': '已配置',
    'config.unconfigured': '未配置',
    'config.none': '(未设置)',
    'source.file': '本地文件',
    'source.environment': '环境变量',
    'source.none': '无',
    'status.line': '{email} · {folder} {total} 封（未读 {unread}）',
    'list.header': '共 {total} 封，本次返回 {shown} 封{offset}',
    'list.offset': '（从第 {start} 封起）',
    'list.row': '{read} {clip} {date}  {from}  {subject}  {id}',
    'list.unread': '未读',
    'list.read': '  ',
    'read.subject': '主题：{value}',
    'read.from': '发件人：{name} <{email}>',
    'read.date': '时间：{value}',
    'read.to': '收件人：{to}{cc}',
    'read.cc': '；抄送：{value}',
    'read.attachments': '附件：{value}',
    'read.empty': '(无主题)',
    'send.sent': '已发送给 {to}{html}：{subject}',
    'send.html': '（HTML 正文）',
    'download.saved': '已保存 {bytes} 字节到 {path}（{type}）',
    'delete.soft': '已移到「已删除」',
    'delete.hard': '已彻底删除',
    'mark.read': '已标记为已读',
    'mark.unread': '已标记为未读',
    'error.prefix': 'dsh-exchange-mail 失败 [{code}]：{message}',
    'error.NOT_CONFIGURED': '尚未配置 Exchange 账号：先执行 setup，或在插件设置页完成初始化。',
    'error.EWS_CREDENTIALS': 'Exchange 拒绝了当前凭据，请检查账号与密码。',
    'error.EWS_TIMEOUT': '连接 Exchange 超时。',
    'error.EWS_UNREACHABLE': '无法连接 EWS 地址，请检查地址、网络与证书。',
    'error.EWS_INVALID': '请求参数不完整或格式不正确。',
    'error.INVALID_CONFIG': '账号配置不完整。',
    'error.MISSING_PASSWORD': '缺少密码：用 --password-stdin 从 stdin 读，或设置 EXCHANGE_MAIL_PASSWORD 环境变量。',
    'error.EWS_FAULT': 'Exchange 拒绝了请求：{message}',
    'error.EWS_AUTH': 'Exchange 未接受 NTLM 认证。',
    'error.EWS_HTTP': 'Exchange 返回了错误状态。',
    'error.INTERNAL': '服务器内部错误。',
    'error.fallback': '未知错误。',
  },
};

export function detectLanguage(env = process.env) {
  const explicit = String(env.DSH_LANGUAGE || '').trim();
  const raw = explicit || String(env.LC_ALL || env.LANG || '').trim();
  return /^zh/i.test(raw) ? 'zh' : 'en';
}

export function cliText(lang, key, vars = {}) {
  const language = lang === 'zh' ? 'zh' : 'en';
  const template = MESSAGES[language][key] ?? MESSAGES.en[key] ?? key;
  return String(template).replace(/\{(\w+)\}/g, (match, name) => {
    const value = vars[name];
    return value === undefined || value === null ? match : String(value);
  });
}

export function cliUsage(lang) {
  return cliText(lang, 'usage');
}

export function cliError(lang, error) {
  const language = lang === 'zh' ? 'zh' : 'en';
  const key = `error.${error?.code}`;
  if (Object.hasOwn(MESSAGES[language], key) || Object.hasOwn(MESSAGES.en, key)) {
    return cliText(language, key, { message: error?.message });
  }
  return error?.message || cliText(language, 'error.fallback');
}

export const CLI_LANGUAGES = ['en', 'zh'];
