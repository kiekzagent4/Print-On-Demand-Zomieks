# Security Policy

## Reporting a vulnerability

**Please do not open a public GitHub issue for security vulnerabilities.**

Instead, email the maintainers directly:

- **Contact:** `security@zomieks.com`

Include:

- A description of the issue and its impact.
- Steps to reproduce (a PoC is ideal but not required).
- The commit SHA / release version you're reporting against, if known.
- Whether you've already disclosed this elsewhere.

We'll acknowledge your report within **72 hours** and aim to provide a status update within 7 days. Once a fix is available we'll coordinate disclosure timing with you.

## Scope

In-scope:

- The API at `apps/api/` (Hono routes, auth, D1 schema, payment flows).
- The web client at `apps/web/`.
- The design-tool package at `packages/design-tool/`.
- The customer worker at `customer-worker-1/`.
- GitHub Actions workflows in `.github/workflows/`.

Out of scope:

- Issues requiring social engineering of admins or partners.
- Denial of service via raw request flooding (Cloudflare already rate-limits at the edge).
- Self-XSS requiring the user to paste attacker-controlled JavaScript into their own devtools.
- Missing security headers on static marketing files.
- Reports from automated scanners without a demonstrated impact.

## Non-security bugs

Regular bugs belong in [GitHub Issues](https://github.com/YOUR-USERNAME/ZomieksPOD/issues).

## Safe harbor

We won't pursue legal action against researchers who:

- Make a good-faith effort to avoid privacy violations, destruction of data, and service interruption during their research.
- Don't exfiltrate more data than necessary to demonstrate the vulnerability.
- Give us a reasonable time to respond before public disclosure.

Thanks for helping keep ZomieksPOD and its users safe.
