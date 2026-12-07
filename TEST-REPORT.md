# Phase 2 implementation and verification — 2026-11-30

## Real R2 activation and verification — 2026-12-04

Enabled R2 for new uploads in ignored server configuration using owner-supplied credentials, and configured the public Vite media origin in ignored `.env.local`. Direct S3 Put/Get/Delete and public HTTPS delivery passed against the actual bucket. A temporary Nest application test instance using persistent local MongoDB verified owner login, library provider `r2`, image upload/re-encoding to WebP, PDF upload, ready asset provider persistence, public reads, browser image decoding, API deletion and authenticated HeadObject 404 after each deletion. Existing local file delivery passed. Temporary cloud objects and test media records were removed, the test session logged out, existing content counts/ready media count remained unchanged, and the temporary application closed. No permanent project servers were launched; none responded on ports 3000/5173/5174 at the time. Saved configuration takes effect on the next normal startup.

Public production build and API typecheck PASS. Evidence: ignored `qa/local-run/r2-api-result.json`. Earlier statements that cloud credentials were absent describe the initial implementation and are superseded by this verification.

## Published skill refresh — 2026-12-01

Confirmed the owner's added skill was already saved and published in MongoDB and returned by public API (10 skills, section enabled). The open public page retained its initial payload indefinitely. The portfolio provider now revalidates on focus, pageshow, visibility restoration and every 15 seconds while visible, avoids overlapping requests, skips unchanged payloads and keeps its last successful data during background failures. Reveal observers also update when the published payload changes so new groups/sections can appear correctly. No owner content was changed.

Public build PASS. `node scripts/qa-content-refresh.mjs` against existing running apps verifies stale-to-current focus refresh, periodic refresh, content preservation on background API failure and rendering the actual saved skill after recovery. Browser interception is isolated; no server was launched or database edited.

## Local media library with R2 retained — 2026-12-01

Added server-selectable local/R2 storage with per-asset provider persistence and backwards-compatible R2 handling. Enabled local mode in the existing ignored local environment; all R2 settings and SDK paths remain. Images/PDFs use the same validation pipeline for both providers. Local file serving requires a ready DB record and a safe UUID key, sets MIME/nosniff and permits cross-origin embedding by the public/admin apps. The public asset allowlist now accepts only the configured API's safe local media route (HTTP loopback only). Admin library includes image thumbnails, open-file links and a provider-neutral upload button.

Seven focused tests PASS, including local write/read/delete, in-use refusal, traversal refusal, and local/R2 coexistence when the selected provider changes. A live browser test uploaded and decoded a local image, uploaded/read a PDF, rejected a disguised SVG, checked public frontend URL acceptance and verified deleted files return 404. Temporary test assets/records were cleaned up; existing user files were untouched. Fixed the default CORP header during this check so images work across the separate local ports. Public/admin/API builds PASS. No new app servers were launched; the existing development watcher loaded changes. R2 cloud integration remains untested without credentials, while injected S3 command transport tests still cover provider selection and deletion routing.

## Unified error feedback — 2026-12-01

Added stable server error codes for login/session, duplicate identifiers, revision conflicts, referenced media, storage configuration, publication requirements and general HTTP failures. Responses include safe validation constraints and a request reference; unexpected errors no longer expose exception messages. Admin feedback displays localized Arabic/English summaries, field lists and inline identifier/input errors with aria-invalid/aria-describedby. Language changes translate an existing error. Public contact uses the same pure error formatter. Both clients handle network failures, timeout, non-JSON responses and unknown errors without displaying raw JSON or the `Error:` prefix. Login failures no longer trigger the expired-session flow. Upload failures use the same translation and session behavior.

Verification: 6 focused tests PASS, covering codes, field messages, duplicate Zod module boundaries, absent request bodies, secret masking, HTML/invalid JSON, failed fetch and timeouts. Seven browser scenarios against the existing running apps PASS: invalid login, inline ID validation, live language change, duplicate ID, network failure, HTML server failure and public contact rate limiting. Input was preserved and no browser JavaScript errors occurred. Failure responses were intercepted in the isolated browser; no test projects/messages were written. Public/admin/API builds PASS. Existing app processes were used without manual launch or restart. Evidence: `qa/local-run/error-feedback-results.json` and `qa/local-run/error-feedback.png`. Full server-starting regression suite was not rerun; its public contact expectation was updated for the new wording.

## Project creation validation fix — 2026-12-01

The reported payload used an Arabic project ID (`مبيامنبي`), outside the required Latin slug format. Valid draft creation was verified through both the service and the running HTTP API (201); temporary draft records were removed. The originally reported 500 was not reproduced with the supplied identifier: current requests returned 422. Added explicit identifier guidance and a client-side save guard, robust recognition of Zod validation errors across module boundaries, and validated the create request envelope so an absent body cannot throw a TypeError/500. Arabic names/descriptions remain supported.

Validation: 2 focused request-validation tests PASS without starting app servers; API and admin builds PASS. A separate browser session against the running apps confirmed an Arabic ID shows the explanatory message, preserves input and sends zero create requests. No application was manually started or restarted. Existing live content was preserved.

## Latest owner-directed change: direct content management

The owner approved all existing content and requested direct editing without preview/approval screens. Singleton admin pages now load editable fields automatically; Save changes immediately publishes validated content. Project/service saves also publish directly. Approval flags are hidden from the editing UI; current profile spelling/phone were confirmed and all 13 active local content documents were published (profile, page content, skills, settings, 3 projects, 6 services). Missing assets/details remain empty; archived records were not restored. A content-only backup was saved under ignored `qa/local-run/content-before-approval-*.json` before mutation.

Validation for this update: admin production build and API typecheck PASS. A separate browser session against the already-running apps verified direct editors on Profile, Page content, Skills and SEO/settings, direct project Save changes, absence of preview/approval gates, logout, and live published phone/content. Evidence: `qa/local-run/direct-edit-results.json`. No application process was started or restarted, and the full test fixture that starts temporary services was deliberately not run. Browser regression source was updated for the new save flow; older preview/draft UI results below describe the previous workflow. Backend draft/published API support remains available.

## Implemented

- Existing React public site preserved and connected to published MongoDB data through NestJS. Explicit loading/error/retry; no silent local JSON CMS fallback. Original bilingual project descriptions and legacy illustrations preserved. API editorial content overrides fixed UI translations.
- Independent bilingual RTL/LTR admin: login, live overview, profile, editorial pages/visibility, projects, skills, services, media upload/reference selection, inbox, SEO/theme settings, password changes, session revocation and audit logs. Form-based bilingual editors, draft save, content preview, publication, archive/unpublish, ordering, search/filter/pagination, upload progress and unsaved-navigation warning.
- MongoDB timestamped collections, unique indexes, idempotent seed, draft/published snapshots and atomic revision conflicts. Initial seed contains exactly 3 projects, 9 skills, 6 services.
- Argon2id owner CLI, opaque server sessions hashed with HMAC, HttpOnly cookies, production Secure, SameSite=Lax, CSRF and exact admin Origin checks on mutations, CORS allowlist, Helmet, validation, rate limits and safe errors. Password changes revoke all sessions. Only one owner is allowed by a unique role index.
- Contact POST persists visitor data privately; admin manages status/notes/deletion. Browser success requires actual server receipt; failures retain input. Mailto remains an alternative, not an automatic reply provider.
- R2 SDK upload/delete implemented, server-generated UUID keys, strict file limits, image decoding/re-encoding to WebP, PDF parser/rewrite, active-PDF rejection, alt text and media-in-use protection. Media references and deletion are serialized in one API process to avoid local races.
- API/database/R2/admin/deployment/rollback documents, environment examples, lockfiles, local Compose and API Dockerfile. No production deployment or DNS/account changes.

## Commands and actual results

Environment: Windows PowerShell, Node 24.19.0, local Google Chrome. MongoDB 7.0.24 ran as a genuine temporary mongod process using mongodb-memory-server. No Docker or persistent production MongoDB was available on this machine. The optional Windows helper extracted mongod from the official MongoDB archive into ignored `qa/mongodb/`.

| Command | Result |
| --- | --- |
| `npm run typecheck` | PASS |
| `npm run typecheck --prefix apps/admin` | PASS |
| `npm run typecheck --prefix apps/api` | PASS |
| `npm run build` | PASS |
| `npm run build --prefix apps/admin` | PASS |
| `npm run build --prefix apps/api` | PASS |
| `node apps/api/test/compiled-smoke.cjs` with MONGOMS_SYSTEM_BINARY set | PASS: compiled Nest runtime, published portfolio, DTO validation and Mongo contact persistence |
| `npm test --prefix apps/api` with MONGOMS_SYSTEM_BINARY set | 12/12 tests PASS (11 scenarios plus parent integration test) |
| `npm run test:browser --prefix apps/api` with MONGOMS_SYSTEM_BINARY and LEGACY_QA=1 | 40/40 checks PASS, including embedded legacy suite |
| Updated `scripts/qa.mjs` against the same temporary services | 40/40 checks PASS |
| `npm audit` in root (2026-11-26) | 0 vulnerabilities |
| `npm audit --prefix apps/api --omit=dev` | 0 vulnerabilities on 2026-11-26; repeat on 2026-11-30 unavailable because registry DNS returned ENOTFOUND |
| `npm audit --prefix apps/admin --omit=dev` | 0 vulnerabilities, including repeat on 2026-11-30 |
| Frontend build scan for Mongo/R2/session/SMTP secret variable names | No matches |
| `git diff --check` | PASS (only normal Windows line-ending notices) |

Initial dependency audit found issues in older Sharp and Zod; upgraded to patched Sharp 0.35.5 and Zod 4.6.7, then reran API integration and type/build checks. Initial admin browser run found low contrast in decorative navigation numbers; fixed and final axe scan passed. Intermediate browser runs during development are superseded by the final successful run.

### Verified backend behavior

Seed repetition without duplicates; original counts; private/admin fields absent from public output; draft project 404; anonymous admin/upload refusal; login Origin check and CSRF enforcement; duplicate slug and stale/concurrent revisions return 409; publish/unpublish/archive and bilingual singleton publication; individual skill visibility reflected in public data and dashboard counts; contact validation/honeypot/rate limiting and real persistence; inbox state and overview counts; valid raster/PDF, disguised SVG, broken PDF and size refusal; referenced-media deletion refusal; missing R2 configuration returns honest 503; injected S3 command-provider upload/delete lifecycle; password revocation and login/logout.

### Verified browser behavior

Public real API load, optional CV/portrait absence, 3 original projects/9 skills/6 services, RTL/LTR, dark/light and widths 320/375/768/1024/1440 (legacy suite also 390), preference persistence, keyboard navigation/skip link, mobile menu, service disclosures, filtering, modal focus/Escape/backdrop, reduced motion, clipboard fallback, failed storage, real contact receipt, failed contact input preservation, API outage/retry. Admin real login/counts, mobile layouts, language switching, bilingual project draft isolation/preview/publish/unpublish, featured badge, publishing individual skill visibility and restoring all nine original skills, private message update, logout revocation and no uncaught browser errors.

Axe WCAG 2.1 AA automatic scans: original public palette in AR/EN × dark/light; proposed blue palette in AR/EN × dark/light; admin dashboard. Zero violations in final scans. Automated scans are not a comprehensive manual accessibility certification. Public theme remains original; blue scans used only the isolated test database.

Local evidence (ignored from Git): `qa/phase2/browser-results.json`, `qa/results.json`, `qa/phase2/legacy-output.txt`, `qa/phase2/axe-*.json`; previews `qa/phase2/admin-ar.png`, `qa/phase2/public-ar.png`, `qa/phase2/proposed-blue-ar.png`.

## Remaining acceptance and practical limits

Production deployment remains separate from local verification. Real R2 bucket upload, public delivery through the supplied `r2.dev` URL and cloud deletion passed on 2026-12-04. A production custom media domain, production hosting and production operational checks have not been performed.

- Production MongoDB, owner account and secrets must be configured through the documented local CLI/environment. Test accounts/passwords/databases were temporary and removed. No default credentials are shipped.
- Dockerfile/Compose are provided but not executed because Docker is not installed. Production TLS/cookie domain operation, backup restoration and R2 disaster recovery remain operator checks.
- Initial deployment supports one API process. Rate limits and media mutation serialization are process-local; distributed limiting/transaction coordination is required before horizontal scaling.
- Preview reviews content fields; it is not an exact full public-page staging preview. Media selectors show the first 100 ready/library records; library listing itself is searchable/paginated. No automatic thumbnails or orphan cleanup job.
- Fixed section order; section visibility works. Skill groups and individual skills have visibility and order controls. UI button labels stay in technical translation files. No drag-and-drop page builder.
- MFA, SMTP sending, SSR/prerender, traffic analytics, automatic backup jobs and message-retention deletion schedules are not implemented. No invented visitor statistics.
- Owner must approve English name spelling, phone, portrait, CV, project roles/technologies/screenshots/links, final domains, privacy retention policy and optional blue palette. See CONTENT-PENDING.md.

## Experience section — 2026-12-07

Added bilingual experience management and a responsive public career timeline. Production builds pass for the public site, admin and API. All 21 API tests pass against an isolated MongoDB process, including date validation, bilingual publishing, draft isolation, revisions, ordering, visibility and archiving for experiences. Browser checks pass for creating/editing/hiding experiences and for Arabic/English, dark/light, widths 320/375/768/1440, with no experience WCAG AA violations or JavaScript errors. Mobile and desktop screenshots were inspected in `qa/phase2/experiences-*.png`.

The browser suite ran on isolated ports 3300/5273/5274 because local development services were already running. The initial cold-load timeout and certificate media URL mismatch were rerun successfully with a longer startup allowance and `LOCAL_MEDIA_BASE_URL` matching the isolated API. Results: `qa/phase2/browser-results.json` plus successful retests in `qa/phase2/browser-retest-results.json`. Existing development services and owner content were not changed.
