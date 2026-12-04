# Phase 2 decisions

- Keep the existing Vite public application and its local illustrations. Add `apps/api` and `apps/admin`; do not rename the repository.
- MongoDB is authoritative. Public content has an explicitly published snapshot; editing drafts never changes that snapshot. Revision checks protect every content save.
- Seed the existing `src/data/portfolio.json` and editorial keys from `i18n.json` without rewriting text. The supplied seed input is retained for provenance, not used to invent missing content.
- Preserve the public lime theme pending visual approval of the proposed blue theme. Admin uses blue/black.
- Owner sessions use random opaque tokens, hashed in MongoDB, HttpOnly cookies, expiry, revocation and a session-bound CSRF token. No public registration or localStorage authentication.
- Upload through the authenticated API; decode/re-encode raster images and parse/rewrite PDFs before R2. No SVG uploads. Legacy local SVGs remain valid.
- No production deployment, DNS changes, SMTP, guessed domain, CV, portrait or unconfirmed project facts.
- Message retention defaults to no automatic deletion until the owner selects a policy. Admin can delete messages. MFA and automated backups remain deployment follow-ups.
- Local integration tests use mongodb-memory-server, which starts a real temporary mongod process; this is never an application persistence provider.
