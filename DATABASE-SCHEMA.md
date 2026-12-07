# MongoDB schema

`apps/api/src/store.ts` defines timestamped Mongoose models with strict schemas and data validation. Internal `_id` is ObjectId. Content API identifiers are immutable `key` (project/service slug, or `primary` for singletons).

| Collection | Contents | Indexes |
| --- | --- | --- |
| profiles | Profile draft, published snapshot, revision | unique key; status/order |
| page_contents | Editorial bilingual copy and section visibility | unique key; status/order |
| projects | Draft and published project, status, revision, publishedAt | unique key; status/order |
| skill_groups | Singleton ordered groups and technologies with optional imageMediaId | unique key |
| experiences | Bilingual role, organization, description, location, dates, current flag, visibility/order; draft and published snapshots, revision | unique key; status/order |
| services | Service draft and published snapshot | unique key; status/order |
| site_settings | SEO, approved origin, theme preset | unique key |
| admin_users | Owner email, argon2id hash, owner role | unique email |
| admin_sessions | HMAC of opaque token, owner ID, CSRF token, expiry | unique tokenHash; expiresAt TTL |
| media_assets | R2 key, kind, verified MIME/size, alt, dimensions, status | unique key; status/createdAt |
| contact_messages | Visitor input, locale, status, private note | status/createdAt |
| audit_logs | Actor ID, action, resource identifier; no bodies/secrets | actorId/createdAt |

Relationships: owner -> sessions; profile -> portrait/CV media; projects -> cover/gallery media; settings -> social image. Media references must be ready and of the expected type. Deletion checks both draft and published references. Content updates compare revision in the same atomic Mongo operation and increment it.

Each media asset now stores `storageProvider: local|r2`. Legacy provider-less records are R2. URLs and deletion use the asset's provider independently of the current upload setting. Local object bytes are stored in `apps/api/uploads`, with only metadata/references in MongoDB. Back up this directory as well as the database when local storage is enabled.

Run seed from the repository: `npm run seed --prefix apps/api`. It uses `$setOnInsert` and never overwrites subsequent CMS edits. Seed creates exactly 3 projects, 9 skill labels in 3 groups and 6 services. It reads the original Phase 1 source files; the supplied JSON is preserved as `apps/api/seed-input.reference.json` for comparison.

Backups: install MongoDB Database Tools. Use `mongodump --uri="$MONGODB_URI" --archive=backup.archive --gzip` from a trusted environment, encrypt and restrict access to the archive. Restore into an isolated database first with `mongorestore --uri="$RESTORE_MONGODB_URI" --archive=backup.archive --gzip`; verify counts, published content, indexes and admin authentication before switching configuration. Do not use `--drop` against production without a reviewed recovery plan. R2 objects require a separate backup; database archives contain references only. A production backup restoration has not been tested in this environment.

Projects store `data.technologyIds` and `published.technologyIds` as catalog references (`group-id/item-id`), rather than copied labels. Skill item IDs are unique within each group. Image URLs and labels are resolved from published skills at read time, including individual public project routes. See `API-CONTRACT.md` for migration and reference integrity rules.
