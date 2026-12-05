# API v1

Base `/api/v1`. Errors: `{code,message,details:[]}`. Lists: `{items,total,page,limit}` (limit <=100). Administrative requests use credentials and `X-CSRF-Token` on mutations. Login requires an allowed Origin. `GET /admin/auth/me` returns a CSRF token for the current session.

Errors also include an opaque `requestId`. Details contain field `path`, safe `message`, validation `rule` and optional `minimum`/`maximum`. Clients translate codes and field constraints; they never render raw server messages or JSON. Specific codes distinguish INVALID_CREDENTIALS, CURRENT_PASSWORD_INCORRECT, DUPLICATE_IDENTIFIER, REVISION_CONFLICT, MEDIA_IN_USE, MEDIA_NOT_READY, MEDIA_TYPE_MISMATCH, STORAGE_UNAVAILABLE and PUBLISH_INCOMPLETE. Unexpected failures use SERVER_ERROR with a generic message; the reference and exception type are logged without request bodies, credentials or stack traces in the response. HTTP status semantics are unchanged.

Public: `GET /health`, `GET /public/portfolio`, `GET /public/projects/:slug`, `POST /public/contact` with name (2–80), email (<=254), message (10–3000), locale, website honeypot. Public portfolio contains only published projections and approved media URLs, never raw database records.

`GET /public/media/:kind/:filename` serves verified ready local image/PDF bytes; unknown, unsafe and deleted keys return 404. Admin media list/upload responses expose `storageProvider` and derived `publicUrl`; the list also includes the currently selected upload `storageProvider`. Provider selection is a server environment setting, not a browser-supplied upload field. Existing provider-less records remain R2 assets.

Authentication: `POST /admin/auth/login` {email,password}, `POST /admin/auth/logout`, `GET /admin/auth/me`, `POST /admin/auth/change-password` {currentPassword,newPassword}, `GET /admin/auth/sessions`, `DELETE /admin/auth/sessions/:id`.

Singletons: `GET /admin/profile|content|skill-groups|settings`; `PUT` same path with `{revision,data,publish:boolean}`. Data shapes are executable Zod schemas in `apps/api/src/validation.ts`. Profile and public project field names retain Phase 1 compatibility. `content` contains `ar`, `en` editorial overrides and section visibility. Fixed UI translations remain local.

`skill-groups.data.groups[]` contains `id`, bilingual `title`, `sortOrder`, `isVisible` and `items[]`. Each administrative skill is `{id,label,sortOrder,isVisible}`; the public projection filters hidden skills/groups, sorts them and returns the original frontend string-label array. Projects expose `isFeatured` to display the featured badge.

Projects/services/certificates: `GET/POST /admin/projects|services|certificates`; `GET/PATCH/DELETE /admin/projects|services|certificates/:id`. Create `{data}`; patch `{revision,data}`; DELETE with `{revision}` archives/hides. `POST /admin/projects|services|certificates/:id/publish|unpublish` with `{revision}`. Resources use `id` as immutable slug; published snapshots remain separate from drafts. All publish/save operations validate data and media references. Conflicting revisions or unique identifiers return 409.

Certificates contain bilingual `title` and `issuer`, optional `issuedAt` (YYYY-MM-DD), `credentialId`, HTTPS `credentialUrl`, image `coverMediaId`, PDF `certificateMediaId`, `sortOrder` and `isVisible`. Publication requires titles and issuers in both languages. Public `certificates[]` includes only published, visible records, sorted by display order, with derived `image` and `document` URLs. Media purpose `certificate` accepts validated images or PDF; referenced files cannot be deleted. `content.enabled.certificates` defaults to true for existing installations without a migration. No certificates are fabricated or seeded.

`GET /admin/overview`, `GET /admin/audit-logs`, `GET /admin/messages`, `GET/PATCH/DELETE /admin/messages/:id` (patch status/adminNote), `GET /admin/media`, `POST /admin/media` multipart file + kind + altAr + altEn, `DELETE /admin/media/:id`. Media uploads require image alt text; CV accepts PDF only. Public media URLs derive exclusively from configured CDN origin. Limits: image 5MiB, PDF 10MiB.

List query: page, limit, search, status, sort (`createdAt`, `-createdAt`, `sortOrder`, `-sortOrder`). Unknown sort values rejected. HTTP 401 unauthenticated, 403 CSRF/origin, 404 absent/unpublished, 409 conflict/in-use, 413 oversized, 415 invalid file, 422 invalid input, 429 rate limited.
