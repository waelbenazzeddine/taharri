# Security policy

## Privacy and execution model

Taharri is a purely client-side application:

- **Zero network exfiltration:** Both the standalone offline file (`dist/index.html`) and the code-split web build (`dist-web/`) enforce a strict Content Security Policy with `default-src 'none'` and `connect-src 'none'`. Financial inputs never leave the browser.
- **Volatile financial state:** Financial records stay in browser memory until explicitly exported as a JSON save or printed by the user. Only non-sensitive UI preferences (language, theme, motion pause) are stored in `localStorage`.
- **Safe rendering and imports:** UI rendering uses typed DOM construction (`document.createElement` / text nodes) with zero `innerHTML`. Imported JSON saves, FX snapshots, and XLSX/XML metal price workbooks are validated against strict schemas (`zod`), a 4 MB file limit, ZIP bounds/decompression caps, and XML entity-injection guards before mutating session state.
- **Content-addressed market data:** Bundled ECB and NBU historical snapshots are pinned by SHA-256 content hashes and checked fail-closed against silent retroactive revisions.

## Reporting a vulnerability

If you discover a security issue (for example in the CSP sealing scripts, ZIP/XLSX/XML parser, save import validation, or GitHub Actions workflows), please open a private security advisory on GitHub or report it directly via the repository's Security tab rather than posting exploit details in a public issue.
