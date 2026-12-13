import "reflect-metadata";
import { MongoMemoryServer } from "mongodb-memory-server";
import { randomBytes } from "node:crypto";
import argon2 from "argon2";
import { createApp } from "../src/app";
import { Store } from "../src/store";
import { Cms } from "../src/cms";
import { seed } from "../src/seed";
import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs/promises";
import os from "node:os";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import sharp from "sharp";

const root = path.resolve(__dirname, "../../..");
const requireRoot = createRequire(path.join(root, "package.json"));
const { chromium, expect } = requireRoot("@playwright/test");
const AxeBuilder = requireRoot("@axe-core/playwright").default;

async function run() {
  const mongo = await MongoMemoryServer.create();
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "loay-technology-browser-"));
  const password = randomBytes(18).toString("hex") + "Aa1!";
  Object.assign(process.env, { NODE_ENV: "test", MEDIA_STORAGE_PROVIDER: "local", LOCAL_UPLOAD_DIR: directory,
    LOCAL_MEDIA_BASE_URL: "http://localhost:3102/api/v1/public/media", MONGODB_URI: mongo.getUri(),
    SESSION_SECRET: randomBytes(40).toString("hex"), ADMIN_ORIGIN: "http://localhost:5186", WEB_ORIGIN: "http://localhost:5185" });
  const app = await createApp(), store = app.get(Store);
  await seed(store);
  await store.models.users.create({ email: "tech@example.test", passwordHash: await argon2.hash(password) });
  await app.listen(3102, "127.0.0.1");
  const processes = [
    spawn(process.execPath, [path.join(root, "apps/admin/node_modules/vite/bin/vite.js"), "--port", "5186", "--strictPort"], {
      cwd: path.join(root, "apps/admin"), stdio: "ignore", windowsHide: true,
      env: { ...process.env, VITE_ADMIN_API_BASE_URL: "http://localhost:3102/api/v1" } }),
    spawn(process.execPath, [path.join(root, "node_modules/vite/bin/vite.js"), "--port", "5185", "--strictPort"], {
      cwd: root, stdio: "ignore", windowsHide: true,
      env: { ...process.env, VITE_PUBLIC_API_BASE_URL: "http://localhost:3102/api/v1" } }),
  ];
  let browser: any;
  try {
    for (const url of ["http://localhost:5185", "http://localhost:5186"]) {
      for (let i = 0; i < 100; i++) {
        try { if ((await fetch(url)).ok) break; } catch {}
        await new Promise(r => setTimeout(r, 100));
      }
    }
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage(), errors: string[] = [];
    page.on("pageerror", (e: Error) => errors.push(e.message));
    page.on("dialog", (dialog: any) => dialog.accept());
    await page.goto("http://localhost:5186");
    await page.locator("input[name=email]").fill("tech@example.test");
    await page.locator("input[name=password]").fill(password);
    await page.locator(".login-card > button").first().click();
    await page.locator(".stats").waitFor();
    await page.getByRole("button", { name: "English", exact: true }).click();
    const nav = (name: string) => page.locator("nav").getByRole("button", { name, exact: true }).click();
    await nav("Skills");
    const imageField = page.locator('[data-media-field="imageMediaId"]').first();
    await imageField.locator("summary").click();
    const png = await sharp({ create: { width: 48, height: 48, channels: 4, background: "#ee6533" } }).png().toBuffer();
    await imageField.locator("input[type=file]").setInputFiles({ name: "html-logo.png", mimeType: "image/png", buffer: png });
    await imageField.getByRole("button", { name: "Upload file", exact: true }).click();
    await expect(imageField.locator("select")).not.toHaveValue("");
    await page.getByRole("button", { name: "Save changes", exact: true }).click();
    await expect(page.locator(".workspace > .notice[role=status]")).toContainText("Saved successfully");
    console.log("PASS upload and publish a technology image");

    await nav("Projects");
    await page.getByRole("button", { name: "Add ＋", exact: true }).click();
    await page.getByLabel("Stable slug", { exact: true }).fill("technology-browser-project");
    for (const [index, ar, en] of [[0, "مشروع تقنيات", "Technology project"], [1, "وصف المشروع", "Project description"]] as const) {
      const bilingual = page.locator(".editor .bilingual").nth(index);
      await bilingual.getByLabel("Arabic", { exact: true }).fill(ar);
      await bilingual.getByLabel("English", { exact: true }).fill(en);
    }
    const picker = page.locator(".technology-field");
    await expect(picker.locator('input[type="checkbox"]')).toHaveCount(9);
    await expect(picker.locator("img")).toHaveCount(1);
    await picker.getByLabel("HTML5", { exact: true }).check();
    await picker.getByLabel("React", { exact: true }).check();
    await picker.getByLabel("Search technologies", { exact: true }).fill("HTML");
    await expect(picker.locator('input[type="checkbox"]')).toHaveCount(1);
    await picker.getByLabel("Search technologies", { exact: true }).fill("");
    await expect(picker.getByLabel("React", { exact: true })).toBeChecked();
    await page.getByRole("button", { name: "Save changes", exact: true }).click();
    await expect(page.locator(".workspace > .notice[role=status]")).toContainText("Saved successfully");
    const project = await store.models.projects.findOne({ key: "technology-browser-project" }).lean();
    assert.equal(project.published.technologyIds.length, 2);
    assert.equal(project.published.technologies, undefined);
    console.log("PASS choose existing technologies, search, preserve selections and persist relations");
    const scan = await new AxeBuilder({ page }).include(".technology-field").withTags(["wcag2a", "wcag2aa"]).analyze();
    assert.deepEqual(scan.violations.map((v: any) => v.id), []);
    for (const width of [375, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    const output = path.join(root, "output", "technology-qa");
    await fs.mkdir(output, { recursive: true });
    await picker.scrollIntoViewIfNeeded();
    await picker.screenshot({ path: path.join(output, "admin-picker.png") });

    const site = await context.newPage();
    site.on("pageerror", (e: Error) => errors.push(e.message));
    await site.goto("http://localhost:5185");
    await expect(site.locator(".skill-pills .technology-pill")).toHaveCount(9);
    const logo = site.locator(".skill-pills img");
    await expect(logo).toHaveCount(1);
    await logo.scrollIntoViewIfNeeded();
    await expect(logo).toHaveJSProperty("naturalWidth", 48);
    await site.locator(".project-card").filter({ hasText: "مشروع تقنيات" }).locator(".project-cover").click();
    await expect(site.locator(".project-modal .technology-pill")).toHaveCount(2);
    await expect(site.locator(".project-modal .technology-pill img")).toHaveJSProperty("naturalWidth", 48);
    await site.locator(".project-modal .tags").screenshot({ path: path.join(output, "project-technologies.png") });
    await site.keyboard.press("Escape");
    await expect(site.locator(".portrait")).toHaveAttribute("src", "/hero-portrait.webp");
    await expect(site.locator(".hero-technologies")).toHaveCount(0);
    const skills = await store.models["skill-groups"].findOne({ key: "primary" }).lean();
    const items = skills.data.groups.flatMap((g: any) => g.items);
    for (const item of items) item.imageMediaId = items[0].imageMediaId;
    await app.get(Cms).save("skill-groups", "primary", { revision: skills.revision, data: skills.data, publish: true }, "owner");
    await nav("Skills");
    const boxes = picker.locator('input[type="checkbox"]');
    for (let i = 0; i < 7; i++) await boxes.nth(i).check();
    await expect(boxes.nth(7)).toBeDisabled();
    await picker.getByRole("button", { name: "Move earlier CSS3" }).click();
    await page.getByRole("button", { name: "Save changes", exact: true }).click();
    await expect(page.locator(".workspace > .notice[role=status]")).toContainText("Saved successfully");
    await site.reload();
    const logos = site.locator(".hero-technologies img");
    await expect(logos).toHaveCount(7);
    await expect(logos.first()).toHaveAttribute("alt", "CSS3");
    await expect(logos.first()).toHaveJSProperty("naturalWidth", 48);
    for (const width of [1440, 375]) {
      await site.setViewportSize({ width, height: 900 });
      await site.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      assert.ok(await site.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await site.screenshot({ path: path.join(output, `hero-${width}.png`), animations: "disabled" });
    }
    console.log("PASS hero portrait fallback, seven published logos, selection limit and ordering");
    assert.deepEqual(errors, []);
    console.log("PASS public skills and project technology images, responsive picker, accessibility and no runtime errors");
  } finally {
    await browser?.close(); processes.forEach(p => p.kill());
    await app.close(); await mongo.stop();
    assert.ok(path.resolve(directory).startsWith(path.resolve(os.tmpdir()) + path.sep));
    await fs.rm(directory, { recursive: true, force: true });
  }
}
void run().catch(e => { console.error(e); process.exitCode = 1; });
