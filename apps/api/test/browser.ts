import "reflect-metadata";
import { MongoMemoryServer } from "mongodb-memory-server";
import { randomBytes } from "node:crypto";
import argon2 from "argon2";
import { createApp } from "../src/app";
import { Store } from "../src/store";
import { seed } from "../src/seed";
import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import sharp from "sharp";
import { PDFDocument } from "pdf-lib";
const root = path.resolve(__dirname, "../../.."),
  requireRoot = createRequire(path.join(root, "package.json"));
const { chromium } = requireRoot("@playwright/test");
const AxeBuilder = requireRoot("@axe-core/playwright").default;
async function run() {
  const mongo = await MongoMemoryServer.create();
  const password = randomBytes(18).toString("hex") + "Aa1!";
  Object.assign(process.env, {
    NODE_ENV: "test",
      MEDIA_STORAGE_PROVIDER:'r2',
    MONGODB_URI: mongo.getUri(),
    SESSION_SECRET: randomBytes(40).toString("hex"),
    ADMIN_ORIGIN: "http://localhost:5174",
    WEB_ORIGIN: "http://localhost:5173",
  });
  const app = await createApp();
  await seed(app.get(Store));
  await app.get(Store).models.users.create({
    email: "browser@example.test",
    passwordHash: await argon2.hash(password),
  });
  await app.listen(3000, "127.0.0.1");
  const processes = [
    spawn(
      process.execPath,
      [
        path.join(root, "node_modules/vite/bin/vite.js"),
        "--host",
        "127.0.0.1",
        "--port",
        "5173",
        "--strictPort",
      ],
      { cwd: root, stdio: "ignore", windowsHide: true },
    ),
    spawn(
      process.execPath,
      [
        path.join(root, "apps/admin/node_modules/vite/bin/vite.js"),
        "--host",
        "127.0.0.1",
        "--port",
        "5174",
        "--strictPort",
      ],
      {
        cwd: path.join(root, "apps/admin"),
        stdio: "ignore",
        windowsHide: true,
      },
    ),
  ];
  let browser: any;
  const results: any[] = [];
  async function check(name: string, fn: () => Promise<void>) {
    try {
      await fn();
      results.push({ name, result: "PASS" });
      console.log(`PASS ${name}`);
    } catch (e) {
      results.push({ name, result: "FAIL", reason: String(e) });
      console.log(`FAIL ${name}: ${e}`);
    }
  }
  try {
    for (const port of [5173, 5174]) {
      let ready = false;
      for (let i = 0; i < 100; i++) {
        try {
          if ((await fetch(`http://localhost:${port}`)).ok) {
            ready = true;
            break;
          }
        } catch {}
        await new Promise((r) => setTimeout(r, 100));
      }
      assert.ok(ready, `Vite ${port} ready`);
    }
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const context = await browser.newContext({ reducedMotion: "reduce" }),
      page = await context.newPage(),
      errors: string[] = [];
    context.setDefaultTimeout(15000);
    page.on("pageerror", (e: any) => errors.push(e.message));
    await fs.mkdir(path.join(root, "qa/phase2"), { recursive: true });
    await check(
      "Public loads real seeded Mongo content and optional assets",
      async () => {
        await page.goto("http://localhost:5173");
        await page.locator(".project-card").first().waitFor();
        assert.equal(await page.locator(".project-card").count(), 3);
        assert.equal(await page.locator(".skill-pills span").count(), 9);
        assert.equal(await page.locator(".service-card").count(), 6);
        assert.equal(await page.locator("#certificates .certificates-empty").count(), 1);
        assert.equal(await page.locator("a[download]").count(), 0);
        assert.equal(await page.locator(".project-cover-note").count(), 3);
        await page.screenshot({
          path: path.join(root, "qa/phase2/public-ar.png"),
          fullPage: true,
        });
      },
    );
    for (const lang of ["ar", "en"])
      for (const theme of ["dark", "light"])
        for (const width of [320, 375, 768, 1024, 1440])
          await check(
            `Public responsive ${lang}/${theme}/${width}`,
            async () => {
              await page.evaluate(
                ({ lang, theme }: any) => {
                  localStorage.setItem("portfolio-locale", lang);
                  localStorage.setItem("portfolio-theme", theme);
                },
                { lang, theme },
              );
              await page.setViewportSize({ width, height: 900 });
              await page.reload();
              await page.locator(".project-card").first().waitFor();
              await page.evaluate(() => document.fonts.ready);
              assert.equal(
                await page.locator("html").getAttribute("dir"),
                lang === "ar" ? "rtl" : "ltr",
              );
              assert.equal(
                await page.locator("html").getAttribute("data-theme"),
                theme,
              );
              assert.ok(
                await page.evaluate(
                  () => document.documentElement.scrollWidth <= innerWidth,
                ),
              );
            },
          );
    await check(
      "Project filtering, dialog focus, Escape and keyboard",
      async () => {
        await page
          .getByRole("button", { name: "Training", exact: true })
          .click();
        assert.equal(await page.locator(".project-card").count(), 1);
        await page.locator(".project-card .text-link").click();
        await page.locator("dialog").waitFor();
        assert.equal(
          await page
            .locator("dialog button")
            .first()
            .evaluate((el: any) => el === document.activeElement),
          true,
        );
        await page.keyboard.press("Escape");
        assert.equal(await page.locator("dialog").count(), 0);
        await page.getByRole("button", { name: "All", exact: true }).click();
      },
    );
    await check(
      "Contact stores in Mongo then clears form; failure preserves input",
      async () => {
        await page
          .getByLabel("Full name", { exact: true })
          .fill("Browser visitor");
        await page
          .getByRole("textbox", { name: "Email", exact: true })
          .fill("browser-visitor@example.test");
        await page
          .getByLabel("Your message", { exact: true })
          .fill("A real browser integration message.");
        await page
          .getByRole("button", { name: "Send message", exact: true })
          .click();
        await page
          .getByRole("status")
          .filter({ hasText: "Your message was received" })
          .waitFor();
        assert.equal(await app.get(Store).models.messages.countDocuments(), 1);
        assert.equal(
          await page.getByLabel("Full name", { exact: true }).inputValue(),
          "",
        );
        await page.route("**/public/contact", (route: any) =>
          route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ code: "SERVER_ERROR" }) }),
        );
        await page.getByLabel("Full name", { exact: true }).fill("Preserve me");
        await page
          .getByRole("textbox", { name: "Email", exact: true })
          .fill("failure@example.test");
        await page
          .getByLabel("Your message", { exact: true })
          .fill("A failed message must stay here.");
        await page
          .getByRole("button", { name: "Send message", exact: true })
          .click();
        await page
          .getByRole("status")
          .filter({ hasText: "server problem" })
          .waitFor();
        assert.equal(
          await page.getByLabel("Full name", { exact: true }).inputValue(),
          "Preserve me",
        );
        await page.unroute("**/public/contact");
      },
    );
    for (const lang of ["ar", "en"])
      for (const theme of ["dark", "light"])
        await check(`Public axe AA ${lang}/${theme}`, async () => {
          await page.evaluate(
            ({ lang, theme }: any) => {
              localStorage.setItem("portfolio-locale", lang);
              localStorage.setItem("portfolio-theme", theme);
            },
            { lang, theme },
          );
          await page.reload();
          await page.locator(".project-card").first().waitFor();
          for (const el of await page.locator("[data-reveal]").all())
            await el.scrollIntoViewIfNeeded();
          const scan = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
            .analyze();
          await fs.writeFile(
            path.join(root, `qa/phase2/axe-public-${lang}-${theme}.json`),
            JSON.stringify(scan.violations, null, 2),
          );
          assert.equal(
            scan.violations.length,
            0,
            JSON.stringify(
              scan.violations.map((v: any) => ({
                id: v.id,
                nodes: v.nodes.map((n: any) => n.target),
              })),
            ),
          );
        });
    await check("API outage and retry screen", async () => {
      await page.route("**/public/portfolio", (route: any) =>
        route.fulfill({ status: 503, body: "{}" }),
      );
      await page.reload();
      await page
        .getByRole("button", { name: "إعادة المحاولة / Retry" })
        .waitFor();
      await page.unroute("**/public/portfolio");
      await page
        .getByRole("button", { name: "إعادة المحاولة / Retry" })
        .click();
      await page.locator(".project-card").first().waitFor();
    });
    if (process.env.LEGACY_QA === "1")
      await check(
        "Phase 1 regression suite updated for server contact",
        async () => {
          await new Promise<void>((resolve, reject) => {
            const child = spawn(
              process.execPath,
              [path.join(root, "scripts/qa.mjs")],
              {
                cwd: root,
                env: { ...process.env, QA_URL: "http://localhost:5173/" },
                windowsHide: true,
                stdio: "pipe",
              },
            );
            let output = "";
            child.stdout.on("data", (d) => (output += d));
            child.stderr.on("data", (d) => (output += d));
            child.on("error", reject);
            child.on("exit", async (code) => {
              await fs.writeFile(
                path.join(root, "qa/phase2/legacy-output.txt"),
                output,
              );
              code === 0
                ? resolve()
                : reject(
                    Error(
                      "Legacy regression failed; see qa/phase2/legacy-output.txt",
                    ),
                  );
            });
          });
        },
      );
    await app.get(Store).models.settings.updateOne({key:'primary'},{$set:{'published.themePreset':'blue'}});
    for(const lang of ['ar','en'])for(const theme of ['dark','light'])await check(`Proposed blue theme axe AA ${lang}/${theme}`,async()=>{
      await page.evaluate(({lang,theme}:any)=>{localStorage.setItem('portfolio-locale',lang);localStorage.setItem('portfolio-theme',theme);},{lang,theme});
      await page.reload();await page.locator('.project-card').first().waitFor();for(const el of await page.locator('[data-reveal]').all())await el.scrollIntoViewIfNeeded();
      const scan=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
      await fs.writeFile(path.join(root,`qa/phase2/axe-blue-${lang}-${theme}.json`),JSON.stringify(scan.violations,null,2));
      if(lang==='ar'&&theme==='dark')await page.screenshot({path:path.join(root,'qa/phase2/proposed-blue-ar.png'),fullPage:true});
      assert.equal(scan.violations.length,0,JSON.stringify(scan.violations.map((v:any)=>({id:v.id,nodes:v.nodes.map((n:any)=>n.target)}))));
    });
    await app.get(Store).models.settings.updateOne({key:'primary'},{$set:{'published.themePreset':'original'}});
    const admin = await context.newPage();
    admin.on("pageerror", (e: any) => errors.push(e.message));
    await check(
      "Admin login, real dashboard and bilingual responsive layouts",
      async () => {
        await admin.goto("http://localhost:5174");
        await admin
          .getByLabel("البريد الإلكتروني")
          .fill("browser@example.test");
        await admin.getByLabel("كلمة المرور", { exact: true }).fill(password);
        await admin
          .getByRole("button", { name: "تسجيل الدخول", exact: true })
          .click();
        await admin.locator(".stats article").first().waitFor();
        assert.match(await admin.locator(".stats").innerText(), /3/);
        await admin.screenshot({
          path: path.join(root, "qa/phase2/admin-ar.png"),
          fullPage: true,
        });
        for (const width of [320, 375, 768, 1024, 1440]) {
          await admin.setViewportSize({ width, height: 900 });
          assert.ok(
            await admin.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          );
        }
        await admin
          .getByRole("button", { name: "English", exact: true })
          .click();
        assert.equal(await admin.locator("html").getAttribute("dir"), "ltr");
        await admin.setViewportSize({ width: 1440, height: 900 });
      },
    );
    await check(
      "Admin edits and saves bilingual published content directly, then unpublishes",
      async () => {
        await admin
          .getByRole("button", { name: "Projects", exact: true })
          .first()
          .click();
        await admin
          .locator(".list-row")
          .first()
          .getByRole("button", { name: "Edit", exact: true })
          .click();
        const en = admin
          .locator(".editor fieldset.bilingual")
          .first()
          .getByLabel("English", { exact: true });
        await en.fill("Browser published title");
        await admin.getByLabel("Featured", {exact:true}).check();
        assert.equal(await admin.getByRole('button',{name:'Preview content',exact:true}).count(),0);
        await admin.getByRole('button',{name:'Save changes',exact:true}).click();
        await admin.getByRole('status').filter({hasText:'Saved successfully'}).waitFor();
        assert.ok(
          JSON.stringify(
            await (
              await fetch("http://localhost:3000/api/v1/public/portfolio")
            ).json(),
          ).includes("Browser published title"),
        );
        await page.reload();
        await page.locator('.featured-label').waitFor();
        assert.equal(await page.locator('.featured-label').count(),1);
        await admin
          .getByRole("button", { name: "×", exact: true })
          .first()
          .click();
        await admin
          .locator(".list-row")
          .first()
          .getByRole("button", { name: "Unpublish", exact: true })
          .click();
        await admin
          .getByRole("status")
          .filter({ hasText: "Saved successfully" })
          .waitFor();
        assert.ok(
          !JSON.stringify(
            await (
              await fetch("http://localhost:3000/api/v1/public/portfolio")
            ).json(),
          ).includes("Browser published title"),
        );
      },
    );
    await check('Admin publishes individual skill visibility and restores original skills',async()=>{
      await admin.getByRole('button',{name:'Skills',exact:true}).first().click();
      await admin.locator('.editor').waitFor();
      assert.equal(await admin.getByRole('button',{name:'Edit content',exact:true}).count(),0);
      assert.equal(await admin.getByLabel('Stable slug',{exact:true}).first().isEnabled(),true);
      for(const visible of [false,true]){
        await admin.locator('.editor input[type=checkbox]').first().setChecked(visible);
        await admin.getByRole('button',{name:'Save changes',exact:true}).click();
        await admin.getByRole('status').filter({hasText:'Saved successfully'}).waitFor();
        await page.reload();await page.locator('.skill-pills').first().waitFor();
        assert.equal(await page.locator('.skill-pills span').count(),visible?9:8);
      }
    });
    await check("Admin manages bilingual experiences and public timeline across mobile layouts", async () => {
      await admin.getByRole("button", { name: "Experience", exact: true }).first().click();
      await admin.getByRole("button", { name: "Add ＋", exact: true }).click();
      await admin.getByLabel("Stable slug", { exact: true }).fill("browser-experience");
      for (const [index, ar, en] of [
        [0, "مطور واجهات", "Frontend developer"], [1, "شركة اختبار", "Test company"],
        [2, "عن بعد", "Remote"], [3, "تطوير واجهات متجاوبة\nتحسين تجربة المستخدم", "Building responsive interfaces\nImproving user experience"],
      ] as const) {
        const field = admin.locator(".editor fieldset.bilingual").nth(index);
        await field.getByLabel("Arabic", { exact: true }).fill(ar);
        await field.getByLabel("English", { exact: true }).fill(en);
      }
      await admin.getByLabel("Start date", { exact: true }).fill("2025-01-01");
      await admin.getByLabel("End date (leave blank for current work)", { exact: true }).fill("2026-01-01");
      await admin.getByLabel("I currently work here", { exact: true }).check();
      assert.equal(await admin.getByLabel("End date (leave blank for current work)", { exact: true }).inputValue(), "");
      await admin.getByRole("button", { name: "Save changes", exact: true }).click();
      await admin.getByRole("status").filter({ hasText: "Saved successfully" }).waitFor();
      for (const lang of ["ar", "en"]) for (const theme of ["dark", "light"]) {
        await page.evaluate(({lang,theme}: any) => { localStorage.setItem("portfolio-locale",lang); localStorage.setItem("portfolio-theme",theme); }, {lang,theme});
        for (const width of [320, 375, 768, 1440]) {
          await page.setViewportSize({width,height:900}); await page.reload();
          await page.locator(".experience-card").waitFor();
          await page.locator("#experiences").scrollIntoViewIfNeeded();
          assert.equal(await page.locator(".experience-card h3").innerText(), lang === "ar" ? "مطور واجهات" : "Frontend developer");
          assert.equal(await page.locator(".experience-current").innerText(), lang === "ar" ? "حتى الآن" : "Present");
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          if(width === 375 || width === 1440) await page.locator("#experiences").screenshot({path:path.join(root, `qa/phase2/experiences-${lang}-${theme}-${width}.png`)});
        }
        const scan = await new AxeBuilder({page}).include("#experiences").withTags(["wcag2a","wcag2aa","wcag21aa"]).analyze();
        assert.deepEqual(scan.violations, []);
      }
      await admin.getByRole("button", { name: "×", exact: true }).first().click();
      await admin.getByRole("button", { name: "Edit", exact: true }).first().click();
      await admin.getByLabel("Visible", {exact:true}).uncheck();
      await admin.getByRole("button", { name: "Save changes", exact: true }).click();
      await admin.getByRole("status").filter({ hasText: "Saved successfully" }).waitFor();
      await page.reload(); await page.locator("#experiences .certificates-empty").waitFor();
      assert.equal(await page.locator(".experience-card").count(),0);
      await admin.getByRole("button", { name: "×", exact: true }).first().click();
    });
    await check("Admin uploads certificate files and publishes bilingual certificates to responsive public cards", async () => {
      const provider = process.env.MEDIA_STORAGE_PROVIDER, directory = process.env.LOCAL_UPLOAD_DIR;
      process.env.MEDIA_STORAGE_PROVIDER = "local";
      process.env.LOCAL_UPLOAD_DIR = await fs.mkdtemp(path.join(root, "qa/phase2/certificate-uploads-"));
      try {
        const pdf = await PDFDocument.create(); pdf.addPage();
        const png = await sharp({ create: { width: 720, height: 510, channels: 3, background: "#e7ecdd" } }).png().toBuffer();
        await admin.getByRole("button", { name: "Media library", exact: true }).first().click();
        for (const file of [
          { name: "browser-certificate.png", mimeType: "image/png", buffer: png },
          { name: "browser-certificate.pdf", mimeType: "application/pdf", buffer: Buffer.from(await pdf.save()) },
        ]) {
          await admin.locator("select[name=kind]").selectOption("certificate");
          await admin.getByLabel("Arabic alt", { exact: true }).fill("شهادة اختبار");
          await admin.getByLabel("English alt", { exact: true }).fill("Test certificate");
          await admin.locator("input[type=file]").setInputFiles(file);
          await admin.getByRole("button", { name: "Upload file", exact: true }).click();
          await admin.getByRole("status").filter({ hasText: "Saved successfully" }).waitFor();
        }
        await admin.getByRole("button", { name: "Certificates", exact: true }).first().click();
        await admin.getByRole("button", { name: "Add ＋", exact: true }).click();
        await admin.getByLabel("Stable slug", { exact: true }).fill("browser-certificate");
        for (const [index, ar, en] of [[0, "شهادة تطوير الويب", "Web Development Certificate"], [1, "جهة تدريب تجريبية", "Test Learning Organization"]] as const) {
          const field = admin.locator(".editor fieldset.bilingual").nth(index);
          await field.getByLabel("Arabic", { exact: true }).fill(ar);
          await field.getByLabel("English", { exact: true }).fill(en);
        }
        await admin.getByLabel("Issue date", { exact: true }).fill("2026-12-06");
        await admin.getByLabel("Credential ID (optional)", { exact: true }).fill("WEB-2026-001");
        await admin.getByLabel("Verification URL (optional)", { exact: true }).fill("https://example.test/verify/WEB-2026-001");
        await admin.getByLabel("Cover", { exact: true }).selectOption({ label: "browser-certificate.png (certificate)" });
        await admin.getByLabel("Certificate PDF", { exact: true }).selectOption({ label: "browser-certificate.pdf (certificate)" });
        await admin.getByRole("button", { name: "Save changes", exact: true }).click();
        await admin.getByRole("status").filter({ hasText: "Saved successfully" }).waitFor();
        for (const lang of ["ar", "en"]) for (const theme of ["dark", "light"]) {
          await page.evaluate(({ lang, theme }: any) => { localStorage.setItem("portfolio-locale", lang); localStorage.setItem("portfolio-theme", theme); }, { lang, theme });
          await page.reload(); await page.locator(".certificate-card").waitFor();
          const image = page.locator(".certificate-preview img");
          await image.scrollIntoViewIfNeeded();
          await image.evaluate((img: HTMLImageElement) => img.decode());
          assert.equal(await page.locator(".certificate-links a").count(), 2);
          const documentLink = await page.locator(".certificate-links a").first().getAttribute("href");
          const response = await fetch(documentLink!); assert.equal(response.status, 200);
          assert.equal(Buffer.from(await response.arrayBuffer()).subarray(0, 5).toString(), "%PDF-");
          for (const width of [320, 375, 768, 1024, 1440]) {
            await page.setViewportSize({ width, height: 900 });
            await page.locator("#certificates").scrollIntoViewIfNeeded();
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${lang}/${theme}/${width} overflow`);
            if (width === 375 || width === 1440) await page.locator("#certificates").screenshot({ path: path.join(root, `qa/phase2/certificates-${lang}-${theme}-${width}.png`) });
          }
          const scan = await new AxeBuilder({ page }).include("#certificates").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
          assert.equal(scan.violations.length, 0, JSON.stringify(scan.violations));
        }
        await admin.getByRole("button", { name: "×", exact: true }).first().click();
      } finally {
        if (provider === undefined) delete process.env.MEDIA_STORAGE_PROVIDER; else process.env.MEDIA_STORAGE_PROVIDER = provider;
        if (directory === undefined) delete process.env.LOCAL_UPLOAD_DIR; else process.env.LOCAL_UPLOAD_DIR = directory;
      }
    });
    await check(
      "Admin reads stored visitor message and updates state",
      async () => {
        await admin
          .getByRole("button", { name: "Inbox", exact: true })
          .first()
          .click();
        await admin
          .locator(".list-row")
          .first()
          .getByRole("button", { name: "Read", exact: true })
          .click();
        await admin
          .locator("form.panel select[name=status]")
          .selectOption("replied");
        await admin.getByLabel("Private note").fill("Browser private note");
        await admin.getByRole("button", { name: "Save", exact: true }).click();
        await admin
          .getByRole("status")
          .filter({ hasText: "Saved successfully" })
          .waitFor();
        assert.equal(
          (await app.get(Store).models.messages.findOne({adminNote:'Browser private note'}).lean()).status,
          "replied",
        );
      },
    );
    await check("Admin axe AA dashboard", async () => {
      await admin
        .getByRole("button", { name: "Overview", exact: true })
        .first()
        .click();
      await admin.locator(".stats").waitFor();
      const scan = await new AxeBuilder({ page: admin })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      await fs.writeFile(
        path.join(root, "qa/phase2/axe-admin.json"),
        JSON.stringify(scan.violations, null, 2),
      );
      assert.equal(
        scan.violations.length,
        0,
        JSON.stringify(
          scan.violations.map((v: any) => ({
            id: v.id,
            nodes: v.nodes.map((n: any) => n.target),
          })),
        ),
      );
    });
    await check("Admin logout revokes session", async () => {
      await admin
        .getByRole("button", { name: "Sign out", exact: true })
        .click();
      await admin
        .getByRole("button", { name: "Sign in", exact: true })
        .waitFor();
      assert.equal(await app.get(Store).models.sessions.countDocuments(), 0);
    });
    await check("No browser JavaScript errors", async () =>
      assert.deepEqual(errors, []),
    );
    await fs.writeFile(
      path.join(root, "qa/phase2/browser-results.json"),
      JSON.stringify({ results, errors }, null, 2),
    );
    if (results.some((r) => r.result === "FAIL")) process.exitCode = 1;
  } finally {
    await browser?.close();
    for (const p of processes) p.kill();
    await app.close();
    await mongo.stop();
  }
}
void run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
