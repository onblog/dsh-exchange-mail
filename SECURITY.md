# Security policy

## Supported versions

The latest `0.1.x` release receives security fixes.

## Reporting a vulnerability

Please use GitHub's **private vulnerability reporting** (Security → Report a vulnerability) instead of a public issue. Include the affected version, a minimal reproduction and the impact you observed. You will get an acknowledgement when the report is triaged; a fix and a coordinated disclosure date are arranged from there.

Do not include real credentials, private keys, mailbox contents or production hostnames in a report. A synthetic EWS response or a redacted trace is enough.

## Security model

`dsh-exchange-mail` is a local-first mail client with a deliberately small surface:

- **The API needs the Host session.** Every `/dsh-exchange-mail/api/*` request goes through `ctx.connection.requestRejection`. The API sends no CORS headers and is meant for the same-origin panel.
- **EWS is HTTPS-only.** The account file accepts only `https://` endpoints. `insecureTls` skips certificate verification when the user explicitly enables it for an internal CA; it is not a silent default.
- **Credentials stay on the machine.** The account is stored in `~/.dsh-exchange-mail/config.json` with mode `0600`, or supplied through `EXCHANGE_MAIL_*` environment variables. `publicAccount()` never returns the password; the panel and CLI receive masked values and `hasPassword`.
- **Message HTML is sanitized.** Scripts, styles, SVG/MathML, forms, media, event attributes, presentational colors, `class`, `id`, `srcset` and `javascript:` links are removed before rendering. Links open with `noopener noreferrer`.
- **Remote images are a tracking risk.** Message bodies load remote images automatically. If that matters, use a dedicated account or filter images at the network boundary.
- **NTLMv2 is a legacy protocol.** Exchange Online increasingly requires Modern Auth/OAuth. This plugin targets deployments that still expose EWS with NTLM, and must only be used over TLS.
- **No telemetry.** The plugin does not phone home or send mail anywhere except the configured EWS endpoint.

## Destructive operations

`delete --hard` and deleting a message while viewing Deleted Items permanently remove it from Exchange. The panel asks for confirmation; the CLI does not prompt, so scripts and agents must confirm with the user before calling it.

## Dependencies

There are no runtime dependencies. The package ships plain ESM and browser JavaScript; `npm install` does not run a build script.
