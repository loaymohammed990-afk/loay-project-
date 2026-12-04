# Portfolio administration

From repository root: `npm ci --prefix apps/admin`, copy `.env.example` inside this directory to `.env`, then `npm run dev --prefix apps/admin`. Default origin must be exactly `http://localhost:5174` to match API `ADMIN_ORIGIN`; use localhost consistently (not 127.0.0.1 in browser URLs).

`npm run typecheck --prefix apps/admin` and `npm run build --prefix apps/admin`. Static output: `apps/admin/dist`. Set public `VITE_ADMIN_API_BASE_URL` and `VITE_PUBLIC_SITE_URL` before building. Never add secrets to VITE variables. Deploy behind HTTPS on the same site as API; do not enable search indexing.

Login uses the owner created by the API CLI. Session cookies are HttpOnly; CSRF is held only in memory and refreshed via `/auth/me`. Administrative data is loaded from Mongo through the API; localStorage is not a CMS or authentication store.

See root `ADMIN-USER-GUIDE.md` for direct editing/saving, file upload, inbox, sessions and audit logs. Content pages open directly in their editor. Save changes publishes immediately without a preview or approval step, as requested by the owner. Media selectors currently show the first 100 library records; library browsing itself is paginated and searchable.
