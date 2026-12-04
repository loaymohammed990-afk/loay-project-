# Portfolio API

Node 22+ (tested on Node 24), NestJS 11, Mongoose/MongoDB, Cloudflare R2 SDK v3. Run commands from repository root unless stated otherwise.

```powershell
$env:MONGOMS_DISABLE_POSTINSTALL='1'
npm ci --prefix apps/api
Copy-Item apps/api/.env.example apps/api/.env
```

Fill `MONGODB_URI`, `SESSION_SECRET` (cryptographically random, >=32 characters), `ADMIN_ORIGIN`, `WEB_ORIGIN`. The API reads `.env` from its working directory. Use an external MongoDB connection (or an existing local MongoDB process for development). Production deployment uses the standalone `apps/api/Dockerfile`, without Compose or a bundled database. See root `COOLIFY-DEPLOYMENT.md`.

```powershell
Set-Location apps/api
npm run seed
# Set OWNER_EMAIL and OWNER_PASSWORD via a secure local environment mechanism.
# Password: >=14 characters with uppercase/lowercase/number/symbol.
npm run owner
# Remove OWNER_PASSWORD from the environment after account creation.
npm run dev
```

The owner command refuses if an owner exists. There is no default account or public registration. Do not put password values into command history or checked-in files. API defaults to port 3000, prefix api/v1. Health: `/api/v1/health`. `npm run build` then `npm start` for compiled runtime. Run `seed`/`owner` via the TypeScript CLI, including from a full development installation before production startup.

Tests from root: `npm test --prefix apps/api`. mongodb-memory-server starts an actual temporary mongod and deletes its database after tests. For an existing executable set `MONGOMS_SYSTEM_BINARY`. Optional Windows download helper: `node scripts/fetch-test-mongo.cjs`, then set that environment variable to the printed path. Browser suite: `npm run test:browser --prefix apps/api` after installing all three apps; it uses ports 3000/5173/5174, starts temporary services and cleans them up. It needs locally installed Chrome.

See root API-CONTRACT, DATABASE-SCHEMA, R2-SETUP and deployment documents. [Nest Mongoose reference](https://docs.nestjs.com/data/mongodb). Secrets and Mongo never enter the frontend bundle. Deploy web/admin/API on approved same-site HTTPS origins for SameSite=Lax cookies. The provided limiter is per-process; use a shared limiter before running multiple API replicas. Run one API process for the initial deployment.
