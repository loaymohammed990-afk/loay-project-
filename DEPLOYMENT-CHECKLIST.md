> Active three-container Coolify instructions: [COOLIFY-DEPLOYMENT.md](COOLIFY-DEPLOYMENT.md).

# Phase 2 deployment checklist

No production deployment, account changes or DNS changes were performed.

- Install from committed lockfiles; run public/admin/API builds and API/browser suites.
- Approve actual web/admin/API domains and blue theme separately. Keep the public theme original until approved.
- Use one API process initially. CORS is the exact web/admin origins. Cookies are HttpOnly, Secure in production, SameSite=Lax. Serve the apps on same-site HTTPS subdomains or a shared origin; unrelated cross-site domains will not work with this cookie policy. Configure TLS at a trusted reverse proxy, strict request limits and frontend CSP/connect/img origins.
- MongoDB must use credentials, TLS where remote, restricted networking and a persistent backup policy. Use a secured externally managed MongoDB: set container `MONGODB_URI` to the external hostname, not localhost. Do not expose the database publicly. This deployment does not use Docker Compose.
- Fill server environment only; rotate a generated SESSION_SECRET and never put it in frontend values. Cookie path follows API_BASE_PATH. Set NODE_ENV=production only behind HTTPS.
- Seed once with the full tooling installation, create owner via CLI, clear temporary owner credentials, then start production image. Seed is safe to repeat but not a restore mechanism.
- Configure R2 bucket/CDN/token through the owner's account; test real image/PDF upload, reference selection, CDN retrieval, removal protection and deletion. These cloud acceptance checks remain pending.
- Choose message retention policy. Currently messages persist until explicit owner deletion; no SMTP provider receives them. Add approved privacy copy before collecting production visitor data.
- Test backup restoration in a separate MongoDB and R2 staging bucket. Set up encrypted scheduled backups outside this app. Test rollback.
- Public health should only expose status. Keep admin noindex, constrain logging, monitor errors and renew certificates. Apply an edge/shared rate limiter if scale changes; default Express limiter uses process memory.
- The current public application remains a Vite SPA. SSR/prerender, real locale routes, MFA, thumbnail generation and automated backup jobs are follow-ups.
- Owner must authorize deployment/DNS changes explicitly.
