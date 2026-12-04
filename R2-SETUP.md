# Cloudflare R2 setup

## Current local configuration — 2026-12-04

R2 is enabled for new uploads (`MEDIA_STORAGE_PROVIDER=r2`) in the ignored `apps/api/.env`, using the owner's supplied bucket credentials. The public application has the corresponding HTTPS media origin in ignored `.env.local`. No credentials are stored in frontend files or these documents. The supplied public `r2.dev` URL was tested; no custom domain or account settings were changed.

Real cloud verification passed: direct S3 upload/read/delete, public HTTPS delivery, authenticated application API image/PDF upload and deletion, persisted `storageProvider=r2`, browser image decoding, and confirmed object absence after deletion. Temporary cloud objects and test media records were removed. Existing local media still loads through its original API URL; existing content and ready assets were retained. The app servers were not running during this change; a temporary application test instance was closed after testing. The saved settings apply when the apps next start normally.

## Local storage and R2 coexistence

Local mode remains available with `MEDIA_STORAGE_PROVIDER=local`. Verified local files are saved persistently under `apps/api/uploads/` (`LOCAL_UPLOAD_DIR=uploads`), and served through `/api/v1/public/media/:kind/:filename`. They are not stored in Git or in frontend bundles. Back up both this directory and MongoDB; in a container mount the directory on persistent storage before using local mode.

To route new uploads to R2, set `MEDIA_STORAGE_PROVIDER=r2`, retain/fill the existing `R2_*` configuration and reload the API using your normal workflow. No R2 integration or settings were removed. Each new asset records its provider, so switching providers changes **new uploads only**. Existing local files remain readable/deletable locally, and existing R2 assets use R2 for URLs/deletion; older records without a provider are treated as R2. There is no automatic migration or copying of files between providers.

`LOCAL_MEDIA_BASE_URL` defaults to `http://localhost:3000/api/v1/public/media`; use the approved HTTPS API URL outside local development. The public frontend permits only verified media paths on its configured API origin, with HTTP restricted to loopback hosts, in addition to the existing HTTPS CDN allowlist. The API checks the ready database record, safe UUID key and MIME type before serving a local file; directories, arbitrary paths and deleted assets are not served.

1. Create a bucket and an API token limited to object read/write in that bucket. Supply `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` through server environment/secrets.
2. Connect an approved public CDN/custom domain. Set `R2_PUBLIC_BASE_URL` to its HTTPS base URL. Set public web `VITE_MEDIA_ORIGIN` to the same **origin**, and rebuild the public application. Never use an S3 API endpoint as the public CDN URL.
3. The browser uploads to the authenticated Nest endpoint. The server generates UUID keys, validates file content, re-encodes raster images to WebP without source EXIF, and parses/re-saves PDFs while rejecting active dictionaries and encrypted/broken documents.
4. Image limit 5 MiB, decoded pixels <=40 million and dimensions <=12000. PDF <=10 MiB, 1–100 pages. SVG/HTML/executables are rejected. Bilingual alt text is required for raster assets.
5. Bucket CORS is unnecessary for proxy uploads. If restricting CDN reads, allow the approved web/admin origins for GET/HEAD. Direct browser PUT and presigned uploads are not implemented.
6. Test an image and PDF using the admin library, select the resulting references in profile/projects/settings, publish, reload the public site and verify CDN delivery. Attempt deletion while referenced; it must fail with 409. Remove both draft and published references before deleting an object.

R2 SDK commands are implemented against Cloudflare's S3-compatible endpoint with region `auto`, following [Cloudflare's SDK reference](https://developers.cloudflare.com/r2/examples/aws/aws-sdk-js-v3/). Actual bucket upload, public delivery and deletion were verified on 2026-12-04 in addition to the existing injected-transport tests.

Keep a separate copy of important R2 objects and test restoration into a staging bucket. Run one API process in the initial deployment; multi-instance media deletion/reference changes require distributed transaction/locking before horizontal scaling.
