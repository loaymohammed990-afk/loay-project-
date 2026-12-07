import "reflect-metadata";
import { MongoMemoryServer } from "mongodb-memory-server";
import { randomBytes, randomUUID } from "node:crypto";
import argon2 from "argon2";
import { createApp } from "../src/app";
import { Store } from "../src/store";
import { seed } from "../src/seed";
import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs/promises";
import os from "node:os";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import sharp from "sharp";
import { PDFDocument } from "pdf-lib";

const root = path.resolve(__dirname, "../../..");
const requireRoot = createRequire(path.join(root, "package.json"));
const { chromium, expect } = requireRoot("@playwright/test");
const AxeBuilder = requireRoot("@axe-core/playwright").default;

async function run() {
  const mongo = await MongoMemoryServer.create();
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "loay-media-browser-"));
  const password = randomBytes(18).toString("hex") + "Aa1!";
  Object.assign(process.env, {
    NODE_ENV: "test", MEDIA_STORAGE_PROVIDER: "local", LOCAL_UPLOAD_DIR: directory,
    LOCAL_MEDIA_BASE_URL: "http://localhost:3101/api/v1/public/media",
    MONGODB_URI: mongo.getUri(), SESSION_SECRET: randomBytes(40).toString("hex"),
    ADMIN_ORIGIN: "http://localhost:5184", WEB_ORIGIN: "http://localhost:5183",
  });
  const app = await createApp();
  const store = app.get(Store);
  await seed(store);
  await store.models.users.create({ email: "media@example.test", passwordHash: await argon2.hash(password) });
  await app.listen(3101, "127.0.0.1");
  const vite = spawn(process.execPath, [path.join(root, "apps/admin/node_modules/vite/bin/vite.js"), "--port", "5184", "--strictPort"], {
    cwd: path.join(root, "apps/admin"), stdio: "ignore", windowsHide: true,
    env: { ...process.env, VITE_ADMIN_API_BASE_URL: "http://localhost:3101/api/v1" },
  });
  let browser: any;
  try {
    for (let i = 0; i < 100; i++) {
      try { if ((await fetch("http://localhost:5184")).ok) break; } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e: Error) => errors.push(e.message));
    page.on("dialog", (dialog: any) => dialog.accept());
    await page.goto("http://localhost:5184");
    await page.locator("input[name=email]").fill("media@example.test");
    await page.locator("input[name=password]").fill(password);
    await page.locator("button[type=submit], .login-card > button").first().click();
    await page.locator(".stats").waitFor();
    await page.getByRole("button", { name: "English", exact: true }).click();
    const nav = (name: string) => page.locator("nav").getByRole("button", { name, exact: true }).click();
    const field = (name: string) => page.locator(`[data-media-field=${name}]`);
    const png = await sharp({ create: { width: 50, height: 40, channels: 3, background: "#e7ecdd" } }).png().toBuffer();
    const image = (name: string) => ({ name, mimeType: "image/png", buffer: png });
    async function uploadFiles(target: any, files: any[]) {
      await target.locator("summary").filter({ hasText: "Upload new media" }).click();
      await target.locator("input[type=file]").setInputFiles(files);
      await target.getByRole("button", { name: "Upload file", exact: true }).click();
      await expect(target.getByRole("button", { name: "Upload file", exact: true })).toBeVisible();
      await expect(target.locator(".notice[role=status]")).toContainText("Saved successfully");
    }
    await nav("Projects");
    await page.getByRole("button", { name: "Add ＋", exact: true }).click();
    await page.getByLabel("Stable slug", { exact: true }).fill("media-batch-project");
    for (const [index, ar, en] of [[0, "مشروع وسائط", "Media project"], [1, "وصف المشروع", "Project description"]] as const) {
      const bilingual = page.locator(".editor .bilingual").nth(index);
      await bilingual.getByLabel("Arabic", { exact: true }).fill(ar);
      await bilingual.getByLabel("English", { exact: true }).fill(en);
    }
    await uploadFiles(field("coverMediaId"), [image("cover.png")]);
    assert.equal(await page.getByLabel("Stable slug", { exact: true }).inputValue(), "media-batch-project");
    await uploadFiles(field("galleryMediaIds"), [image("gallery-1.png"), image("gallery-2.png")]);
    await expect(field("galleryMediaIds").locator(".media-selected-row")).toHaveCount(2);
    const uploaded = await store.models.media.find({ status: "ready" }).lean();
    assert.equal(uploaded.length, 3);
    assert.ok(uploaded.every((m: any) => m.alt.ar === "" && m.alt.en === ""));
    console.log("PASS direct cover and batch gallery uploads preserve edits with empty descriptions");

    const gallery = field("galleryMediaIds");
    await gallery.locator("summary").filter({ hasText: "Choose images from media library" }).click();
    await gallery.getByRole("button", { name: "Clear selection", exact: true }).click();
    await gallery.getByRole("button", { name: "Select shown images", exact: true }).click();
    await expect(gallery.locator(".media-selected-row")).toHaveCount(3);
    await gallery.getByRole("button", { name: "Select shown images", exact: true }).click();
    await expect(gallery.locator(".media-selected-row")).toHaveCount(3);
    const firstName = await gallery.locator(".media-selected-row > span").first().textContent();
    await gallery.getByRole("button", { name: "Move down", exact: true }).first().click();
    assert.equal(await gallery.locator(".media-selected-row > span").nth(1).textContent(), firstName);
    await gallery.getByRole("button", { name: "Remove file", exact: true }).last().click();
    await page.getByRole("button", { name: "Save changes", exact: true }).click();
    await expect(page.locator(".workspace > .notice[role=status]")).toContainText("Saved successfully");
    const saved = await store.models.projects.findOne({ key: "media-batch-project" }).lean();
    assert.equal(saved.published.galleryMediaIds.length, 2);
    assert.ok(saved.published.coverMediaId);
    const portfolio = await (await fetch("http://localhost:3101/api/v1/public/portfolio")).json();
    assert.equal(portfolio.projects.find((p: any) => p.id === "media-batch-project").gallery.length, 2);
    console.log("PASS library batch selection, deduplication, ordering, removal and publishing");

    // A failed file leaves successful uploads selected; retry only resubmits failed files.
    await gallery.locator("input[type=file]").setInputFiles([image("partial-good.png"), { name: "broken.png", mimeType: "image/png", buffer: Buffer.from("invalid image") }]);
    await gallery.getByRole("button", { name: "Upload file", exact: true }).click();
    await expect(gallery.getByRole("alert")).toBeVisible();
    await expect(gallery.locator(".media-selected-row")).toHaveCount(3);
    await gallery.getByRole("button", { name: "Upload file", exact: true }).click();
    await expect(gallery.getByRole("button", { name: "Upload file", exact: true })).toBeEnabled();
    assert.equal(await store.models.media.countDocuments({ originalName: "partial-good.png" }), 1);
    console.log("PASS partial batch failure retains successes and avoids duplicate uploads on retry");

    await nav("Certificates");
    await page.getByRole("button", { name: "Add ＋", exact: true }).click();
    const pdf = await PDFDocument.create(); pdf.addPage();
    await uploadFiles(field("certificateMediaId"), [{ name: "certificate.pdf", mimeType: "application/pdf", buffer: Buffer.from(await pdf.save()) }]);
    await expect(field("certificateMediaId").locator("select")).not.toHaveValue("");
    assert.equal(await field("coverMediaId").locator("select option").filter({ hasText: "certificate.pdf" }).count(), 0);
    console.log("PASS direct certificate PDF upload and image/PDF filtering");

    await nav("Media library");
    const library = page.locator(".panel.upload");
    await library.locator("input[type=file]").setInputFiles([image("library-1.png"), image("library-2.png")]);
    await library.getByRole("button", { name: "Upload file", exact: true }).click();
    await expect(library.getByRole("status")).toContainText("Saved successfully");
    assert.equal(await store.models.media.countDocuments({ originalName: /^library-/ }), 2);
    console.log("PASS multiple file upload from media management with optional descriptions");

    // Keep older assets selectable when the media library spans multiple API pages.
    await fs.mkdir(path.join(directory, "other"), { recursive: true });
    const webp = await sharp(png).webp().toBuffer();
    const extra = await Promise.all(Array.from({ length: 101 }, async (_, i) => {
      const name = `${randomUUID()}.webp`;
      await fs.writeFile(path.join(directory, "other", name), webp);
      return { storageProvider: "local", key: `other/${name}`, kind: "other", mimeType: "image/webp", originalName: `extra-${i}.webp`, alt: { ar: "", en: "" }, status: "ready" };
    }));
    await store.models.media.insertMany(extra);
    await nav("Projects");
    await page.locator(".list-row").filter({ hasText: "Media project" }).getByRole("button", { name: "Edit", exact: true }).click();
    await expect(field("coverMediaId").locator("select")).toHaveValue(saved.published.coverMediaId);
    await field("galleryMediaIds").locator("summary").filter({ hasText: "Choose images from media library" }).click();
    await expect(field("galleryMediaIds").locator(".media-grid input")).toHaveCount(107);
    await field("galleryMediaIds").getByRole("button", { name: "Select shown images", exact: true }).click();
    await expect(field("galleryMediaIds").locator(".media-selected-row")).toHaveCount(20);
    await expect(field("galleryMediaIds").locator(".media-grid input:checked")).toHaveCount(20);
    await expect(field("galleryMediaIds").locator("input[type=file]")).toBeDisabled();
    console.log("PASS complete library beyond 100 assets and gallery limit of 20 unique images");

    await nav("Profile");
    await field("portraitMediaId").waitFor();
    await uploadFiles(field("portraitMediaId"), [image("portrait.png")]);
    await expect(field("portraitMediaId").locator("select")).not.toHaveValue("");
    await field("cvMediaId").locator("summary").click();
    assert.equal(await field("cvMediaId").locator("input[type=file]").getAttribute("accept"), "application/pdf");
    await nav("SEO & identity");
    await field("ogImageMediaId").waitFor();
    await uploadFiles(field("ogImageMediaId"), [image("social.png")]);
    console.log("PASS upload controls on profile, CV and social image fields");

    for (const language of ["en", "ar"]) {
      if (language === "ar") await page.getByRole("button", { name: "العربية", exact: true }).click();
      for (const width of [375, 1440]) {
        await page.setViewportSize({ width, height: 1000 });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${language}/${width} overflow`);
      }
    }
    const scan = await new AxeBuilder({ page }).include(".media-field").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    assert.deepEqual(scan.violations.map((v: any) => v.id), []);
    assert.deepEqual(errors, []);
    console.log("PASS Arabic/English responsive media fields, accessibility and no browser errors");
  } finally {
    await browser?.close();
    vite.kill();
    await app.close();
    await mongo.stop();
    // Only the unique test directory under the OS temp directory is removed.
    assert.ok(path.resolve(directory).startsWith(path.resolve(os.tmpdir()) + path.sep));
    await fs.rm(directory, { recursive: true, force: true });
  }
}
void run().catch((error) => { console.error(error); process.exitCode = 1; });
