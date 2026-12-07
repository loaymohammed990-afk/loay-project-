import "reflect-metadata";
import { test } from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import argon2 from "argon2";
import sharp from "sharp";
import { PDFDocument } from "pdf-lib";
import { randomBytes } from "node:crypto";
import { createApp } from "../src/app";
import { Store } from "../src/store";
import { seed } from "../src/seed";
import { validateFile } from "../src/media";
import { Media } from "../src/media";

test("real MongoDB API integration", async (t) => {
  const mongo = await MongoMemoryServer.create();
  Object.assign(process.env, {
    NODE_ENV: "test",
    MEDIA_STORAGE_PROVIDER:'r2',
    R2_ACCOUNT_ID: "",
    R2_ACCESS_KEY_ID: "",
    R2_SECRET_ACCESS_KEY: "",
    R2_BUCKET_NAME: "",
    R2_PUBLIC_BASE_URL: "",
    MONGODB_URI: mongo.getUri(),
    SESSION_SECRET: randomBytes(40).toString("hex"),
    ADMIN_ORIGIN: "http://localhost:5174",
    WEB_ORIGIN: "http://localhost:5173",
  });
  const app = await createApp(),
    store = app.get(Store),
    http = app.getHttpServer();
  try {
    await t.test(
      "seed twice preserves exact original content and counts",
      async () => {
        await seed(store);
        await seed(store);
        assert.equal(await store.models.projects.countDocuments(), 3);
        assert.equal(await store.models.services.countDocuments(), 6);
        const p = (
          await request(http).get("/api/v1/public/portfolio").expect(200)
        ).body;
        assert.equal(
          p.skillGroups.reduce((n: number, g: any) => n + g.items.length, 0),
          9,
        );
        assert.equal(p.projects.length, 3);
        assert.equal(p.profile.cv, undefined);
        assert.equal(p.profile.phone, "");
        assert.ok(p.projects.every((p: any) => p.illustrative));
      },
    );
    await t.test("anonymous administration and upload denied", async () => {
      for (const path of [
        "/admin/projects",
        "/admin/messages",
        "/admin/audit-logs",
      ])
        await request(http)
          .get("/api/v1" + path)
          .expect(401);
      await request(http).post("/api/v1/admin/media").expect(401);
      await request(http)
        .post("/api/v1/admin/projects")
        .send({ data: {} })
        .expect(401);
    });
    const password = "Integration-Only-12345!";
    await store.models.users.create({
      email: "owner@example.test",
      passwordHash: await argon2.hash(password),
    });
    const agent = request.agent(http);
    let csrf = "";
    await t.test("login origin, CSRF, opaque revocable session", async () => {
      await agent
        .post("/api/v1/admin/auth/login")
        .send({ email: "owner@example.test", password })
        .expect(403);
      const login = await agent
        .post("/api/v1/admin/auth/login")
        .set("Origin", process.env.ADMIN_ORIGIN!)
        .send({ email: "owner@example.test", password })
        .expect(201);
      csrf = login.body.csrf;
      assert.ok(login.headers["set-cookie"][0].includes("HttpOnly"));
      const me = await agent.get("/api/v1/admin/auth/me").expect(200);
      assert.equal(me.body.csrf, csrf);
      await agent.put("/api/v1/admin/profile").send({}).expect(403);
    });
    const auth = (r: any) =>
      r.set("Origin", process.env.ADMIN_ORIGIN!).set("X-CSRF-Token", csrf);
    let project: any;
    await t.test(
      "draft isolation, publish, revision conflict, duplicate slug, archive",
      async () => {
        const orig = await store.models.projects
          .findOne({ key: "al-wassabi" })
          .lean();
        const data = {
          ...orig.data,
          id: "integration-draft",
          name: { ar: "عنوان اختبار", en: "Test draft" },
        };
        project = (
          await auth(agent.post("/api/v1/admin/projects"))
            .send({ data })
            .expect(201)
        ).body;
        await request(http)
          .get("/api/v1/public/projects/integration-draft")
          .expect(404);
        let pub = (await request(http).get("/api/v1/public/portfolio")).body;
        assert.equal(pub.projects.length, 3);
        assert.ok(!JSON.stringify(pub).includes("Test draft"));
        await auth(agent.post("/api/v1/admin/projects"))
          .send({ data })
          .expect(409);
        await auth(agent.patch("/api/v1/admin/projects/integration-draft"))
          .send({ revision: 9, data })
          .expect(409);
        project = (
          await auth(
            agent.post("/api/v1/admin/projects/integration-draft/publish"),
          )
            .send({ revision: 0 })
            .expect(201)
        ).body;
        await request(http)
          .get("/api/v1/public/projects/integration-draft")
          .expect(200);
        const changed = {
          ...project.data,
          name: { ar: "مسودة مخفية", en: "Secret unpublished edit" },
        };
        project = (
          await auth(agent.patch("/api/v1/admin/projects/integration-draft"))
            .send({ revision: project.revision, data: changed })
            .expect(200)
        ).body;
        assert.equal(
          (await request(http).get("/api/v1/public/projects/integration-draft"))
            .body.name.en,
          "Test draft",
        );
        await auth(agent.delete("/api/v1/admin/projects/integration-draft"))
          .send({ revision: project.revision })
          .expect(200);
        await request(http)
          .get("/api/v1/public/projects/integration-draft")
          .expect(404);
      },
    );
    await t.test(
      "singleton bilingual draft isolation and publication",
      async () => {
        let p = (await agent.get("/api/v1/admin/profile")).body;
        const d = { ...p.data, role: { ar: "مسمى اختبار", en: "Test role" } };
        p = (
          await auth(agent.put("/api/v1/admin/profile"))
            .send({ revision: p.revision, data: d, publish: false })
            .expect(200)
        ).body;
        assert.notEqual(
          (await request(http).get("/api/v1/public/portfolio")).body.profile
            .role.en,
          "Test role",
        );
        await auth(agent.put("/api/v1/admin/profile"))
          .send({ revision: p.revision, data: d, publish: true })
          .expect(200);
        assert.equal(
          (await request(http).get("/api/v1/public/portfolio")).body.profile
            .role.en,
          "Test role",
        );
      },
    );
    await t.test('individual skill visibility affects published site and real overview counts',async()=>{
      let doc=(await agent.get('/api/v1/admin/skill-groups')).body;
      const original=structuredClone(doc.data),changed=structuredClone(original);changed.groups[0].items[0].isVisible=false;
      doc=(await auth(agent.put('/api/v1/admin/skill-groups')).send({revision:doc.revision,data:changed,publish:true}).expect(200)).body;
      const pub=(await request(http).get('/api/v1/public/portfolio')).body;assert.equal(pub.skillGroups.reduce((n:number,g:any)=>n+g.items.length,0),8);
      assert.equal((await agent.get('/api/v1/admin/overview')).body.visibleSkills,8);
      await auth(agent.put('/api/v1/admin/skill-groups')).send({revision:doc.revision,data:original,publish:true}).expect(200);
    });
    await t.test(
      "contact validation, storage, inbox, private notes and counts",
      async () => {
        await request(http)
          .post("/api/v1/public/contact")
          .send({ name: "  ", email: "bad", message: "short" })
          .expect(422);
        await request(http)
          .post("/api/v1/public/contact")
          .send({
            name: "Visitor",
            email: "visitor@example.test",
            message: "Integration message",
            website: "bot",
          })
          .expect(403);
        await request(http)
          .post("/api/v1/public/contact")
          .send({
            name: "Visitor",
            email: "visitor@example.test",
            message: "Integration message",
            locale: "ar",
            website: "",
          })
          .expect(201);
        const inbox = (await agent.get("/api/v1/admin/messages")).body;
        assert.equal(inbox.total, 1);
        const id = inbox.items[0]._id;
        await auth(agent.patch(`/api/v1/admin/messages/${id}`))
          .send({ status: "read", adminNote: "PRIVATE-INBOX-NOTE" })
          .expect(200);
        assert.equal(
          (await agent.get("/api/v1/admin/overview")).body.newMessages,
          0,
        );
        const pub = (await request(http).get("/api/v1/public/portfolio")).body;
        for (const secret of [
          "PRIVATE-INBOX-NOTE",
          "visitor@example.test",
          "passwordHash",
          "csrf",
          "tokenHash",
        ])
          assert.ok(!JSON.stringify(pub).includes(secret));
        await auth(agent.delete(`/api/v1/admin/messages/${id}`)).expect(200);
        assert.equal(await store.models.messages.countDocuments(), 0);
        for (let i = 0; i < 3; i++)
          await request(http)
            .post("/api/v1/public/contact")
            .send({})
            .expect(i === 2 ? 429 : 422);
      },
    );
    await t.test(
      "media validation, references and missing R2 fail honestly",
      async () => {
        const png = await sharp({
          create: { width: 10, height: 10, channels: 3, background: "#1268d0" },
        })
          .png()
          .toBuffer();
        const file = (buffer: Buffer, name: string, mime: string) =>
          ({
            buffer,
            size: buffer.length,
            originalname: name,
            mimetype: mime,
          }) as Express.Multer.File;
        const image = await validateFile(
          file(png, "real.png", "image/png"),
          "portrait",
        );
        assert.equal(image.mimeType, "image/webp");
        assert.equal(image.width, 10);
        await assert.rejects(() =>
          validateFile(
            file(
              Buffer.from('<svg onload="evil()"/>'),
              "fake.png",
              "image/png",
            ),
            "portrait",
          ),
        );
        await assert.rejects(() =>
          validateFile(
            file(
              Buffer.from("%PDF-not-a-document"),
              "bad.pdf",
              "application/pdf",
            ),
            "cv",
          ),
        );
        await assert.rejects(() =>
          validateFile(
            { ...file(png, "big.png", "image/png"), size: 6000000 },
            "portrait",
          ),
        );
        const pdf = await PDFDocument.create();
        pdf.addPage();
        assert.equal(
          (
            await validateFile(
              file(Buffer.from(await pdf.save()), "cv.pdf", "application/pdf"),
              "cv",
            )
          ).mimeType,
          "application/pdf",
        );
        await auth(agent.post("/api/v1/admin/media"))
          .field("kind", "portrait")
          .field("altAr", "صورة")
          .field("altEn", "Portrait")
          .attach("file", png, {
            filename: "image.png",
            contentType: "image/png",
          })
          .expect(503);
        const m = await store.models.media.create({
          key: "portrait/test.webp",
          kind: "portrait",
          mimeType: "image/webp",
          status: "ready",
        });
        let profile = (await agent.get("/api/v1/admin/profile")).body;
        await auth(agent.put("/api/v1/admin/profile"))
          .send({
            revision: profile.revision,
            data: { ...profile.data, portraitMediaId: String(m._id) },
          })
          .expect(200);
        await auth(agent.delete(`/api/v1/admin/media/${m._id}`)).expect(409);
      },
    );
    await t.test(
      "R2 command provider upload and deletion lifecycle (mock transport)",
      async () => {
        const media = app.get(Media),
          original = media.client.bind(media),
          commands: any[] = [];
        media.client = (() => ({
          send: async (command: any) => {
            commands.push(command);
            return {};
          },
        })) as any;
        try {
          const png = await sharp({
            create: {
              width: 16,
              height: 16,
              channels: 3,
              background: "#2478c0",
            },
          })
            .png()
            .toBuffer();
          const response = await auth(agent.post("/api/v1/admin/media"))
            .field("kind", "project_cover")
            .field("altAr", "غلاف")
            .field("altEn", "Cover")
            .attach("file", png, {
              filename: "original.png",
              contentType: "image/png",
            })
            .expect(201);
          assert.equal(response.body.mimeType, "image/webp");
          assert.match(response.body.key, /^project_cover\/[a-f0-9-]+\.webp$/);
          assert.equal(commands[0].constructor.name, "PutObjectCommand");
          assert.equal(commands[0].input.ContentType, "image/webp");
          await auth(
            agent.delete(`/api/v1/admin/media/${response.body._id}`),
          ).expect(200);
          assert.equal(commands[1].constructor.name, "DeleteObjectCommand");
          assert.equal(
            (await store.models.media.findById(response.body._id).lean())
              .status,
            "deleted",
          );
          for (const fields of [{}, { altAr: "", altEn: "" }, { altAr: "   ", altEn: "Image only" }]) {
            let upload = auth(agent.post("/api/v1/admin/media")).field("kind", "project_gallery");
            for (const [key, value] of Object.entries(fields)) upload = upload.field(key, value);
            const optional = await upload.attach("file", png, { filename: "optional.png", contentType: "image/png" }).expect(201);
            assert.deepEqual(optional.body.alt, { ar: "", en: fields.altEn || "" });
            await auth(agent.delete(`/api/v1/admin/media/${optional.body._id}`)).expect(200);
          }
          await auth(agent.post("/api/v1/admin/media"))
            .field("kind", "project_gallery").field("altAr", "a".repeat(301))
            .attach("file", png, { filename: "too-long.png", contentType: "image/png" }).expect(422);
        } finally {
          media.client = original;
        }
      },
    );
    await t.test("experiences validate dates, publish bilingually, preserve drafts, order, hide and archive", async () => {
      const base = "/api/v1/admin/experiences";
      const portfolio = async () => (await request(http).get("/api/v1/public/portfolio").expect(200)).body;
      const data = { id: "frontend-role", title: { ar: "مطور واجهات", en: "Frontend developer" },
        organization: { ar: "جهة اختبار", en: "Test organization" },
        description: { ar: "تطوير واجهات الويب", en: "Developing web interfaces" },
        startDate: "2025-01-01", endDate: "", isCurrent: true };
      await request(http).get(base).expect(401);
      for (const invalid of [
        { ...data, startDate: "2025-02-30" },
        { ...data, isCurrent: false },
        { ...data, endDate: "2024-12-01", isCurrent: false },
        { ...data, endDate: "2026-01-01" },
        { ...data, title: { ar: "<script>", en: "Role" } },
      ]) await auth(agent.post(base)).send({ data: invalid }).expect(422);
      let doc = (await auth(agent.post(base)).send({ data }).expect(201)).body;
      assert.deepEqual((await portfolio()).experiences, []);
      await auth(agent.post(base)).send({ data }).expect(409);
      await agent.get(base + "?search=Frontend").expect(200).then(r => assert.equal(r.body.total, 1));
      await agent.get(base + "/" + data.id).expect(200);
      doc = (await auth(agent.post(base + "/" + data.id + "/publish")).send({ revision: doc.revision }).expect(201)).body;
      assert.equal((await portfolio()).experiences[0].organization.en, data.organization.en);
      assert.equal((await portfolio()).experiences[0].revision, undefined);
      await auth(agent.patch(base + "/" + data.id)).send({ revision: 0, data }).expect(409);
      await auth(agent.patch(base + "/" + data.id)).send({ revision: doc.revision, data: { ...doc.data, title: { ar: "", en: "" } }, publish: true }).expect(422);
      doc = (await auth(agent.patch(base + "/" + data.id)).send({ revision: doc.revision, data: { ...doc.data, title: { ar: "مسودة", en: "Draft" } } }).expect(200)).body;
      assert.equal((await portfolio()).experiences[0].title.en, data.title.en);
      let second = (await auth(agent.post(base)).send({ data: { ...data, id: "earlier-role", sortOrder: 2, isCurrent: false, endDate: "2026-01-01" } }).expect(201)).body;
      second = (await auth(agent.post(base + "/earlier-role/publish")).send({ revision: second.revision }).expect(201)).body;
      assert.deepEqual((await portfolio()).experiences.map((x: any) => x.id), [data.id, "earlier-role"]);
      doc = (await auth(agent.patch(base + "/" + data.id)).send({ revision: doc.revision, data: { ...data, isVisible: false }, publish: true }).expect(200)).body;
      assert.equal((await portfolio()).experiences.length, 1);
      await auth(agent.delete(base + "/" + data.id)).send({ revision: doc.revision }).expect(200);
      await auth(agent.post(base + "/earlier-role/unpublish")).send({ revision: second.revision }).expect(201);
      assert.deepEqual((await portfolio()).experiences, []);
      await store.models.content.updateOne({ key: "primary" }, { $unset: { "published.enabled.experiences": 1 } });
      assert.equal((await portfolio()).content.enabled.experiences, true);
    });
    await t.test("certificates support validated media, publishing, ordering, visibility and archive", async () => {
      const media = app.get(Media), original = media.client.bind(media);
      const cdn = process.env.R2_PUBLIC_BASE_URL;
      process.env.R2_PUBLIC_BASE_URL = "https://certificates.example.test";
      media.client = (() => ({ send: async () => ({}) })) as any;
      try {
        const pdf = await PDFDocument.create(); pdf.addPage();
        const upload = await auth(agent.post("/api/v1/admin/media"))
          .field("kind", "certificate").field("altAr", "").field("altEn", "")
          .attach("file", Buffer.from(await pdf.save()), { filename: "certificate.pdf", contentType: "application/pdf" }).expect(201);
        const png = await sharp({ create: { width: 20, height: 15, channels: 3, background: "#d3f579" } }).png().toBuffer();
        const image = await auth(agent.post("/api/v1/admin/media"))
          .field("kind", "certificate").field("altAr", "شهادة").field("altEn", "Certificate")
          .attach("file", png, { filename: "certificate.png", contentType: "image/png" }).expect(201);
        const data = {
          id: "web-certificate", title: { ar: "تطوير الويب", en: "Web Development" },
          issuer: { ar: "جهة اختبار", en: "Test issuer" }, issuedAt: "2026-12-06",
          credentialId: "WEB-001", credentialUrl: "https://issuer.example.test/verify/WEB-001",
          coverMediaId: image.body._id, certificateMediaId: upload.body._id,
        };
        for (const invalid of [
          { ...data, issuedAt: "2026-02-30" },
          { ...data, credentialUrl: "javascript:alert(1)" },
          { ...data, certificateMediaId: image.body._id },
          { ...data, coverMediaId: upload.body._id },
          { ...data, certificateMediaId: "000000000000000000000000" },
        ]) await auth(agent.post("/api/v1/admin/certificates")).send({ data: invalid }).expect(422);
        const created = (await auth(agent.post("/api/v1/admin/certificates")).send({ data }).expect(201)).body;
        const publicPortfolio = async () => (await request(http).get("/api/v1/public/portfolio").expect(200)).body;
        assert.deepEqual((await publicPortfolio()).certificates, []);
        await agent.get("/api/v1/admin/certificates?search=Web").expect(200).then(r => assert.equal(r.body.total, 1));
        await agent.get("/api/v1/admin/certificates/web-certificate").expect(200);
        let doc = (await auth(agent.post("/api/v1/admin/certificates/web-certificate/publish")).send({ revision: created.revision }).expect(201)).body;
        let published = (await publicPortfolio()).certificates;
        assert.equal(published[0].title.en, "Web Development");
        assert.equal(published[0].document, upload.body.publicUrl);
        assert.equal(published[0].image, image.body.publicUrl);
        assert.equal(published[0].certificateMediaId, undefined);
        assert.equal(published[0].revision, undefined);
        await auth(agent.delete(`/api/v1/admin/media/${upload.body._id}`)).expect(409);
        await auth(agent.delete(`/api/v1/admin/media/${image.body._id}`)).expect(409);
        await auth(agent.patch("/api/v1/admin/certificates/web-certificate")).send({ revision: 0, data }).expect(409);
        const second = (await auth(agent.post("/api/v1/admin/certificates"))
          .send({ data: { ...data, id: "second-certificate", sortOrder: 2 } }).expect(201)).body;
        await auth(agent.post("/api/v1/admin/certificates/second-certificate/publish")).send({ revision: second.revision }).expect(201);
        assert.deepEqual((await publicPortfolio()).certificates.map((c: any) => c.id), [data.id, "second-certificate"]);
        doc = (await auth(agent.patch("/api/v1/admin/certificates/web-certificate"))
          .send({ revision: doc.revision, data: { ...doc.data, isVisible: false }, publish: true }).expect(200)).body;
        assert.equal((await publicPortfolio()).certificates.length, 1);
        await auth(agent.delete("/api/v1/admin/certificates/web-certificate")).send({ revision: doc.revision }).expect(200);
        await auth(agent.post("/api/v1/admin/certificates/second-certificate/unpublish")).send({ revision: 1 }).expect(201);
        assert.deepEqual((await publicPortfolio()).certificates, []);
        // Existing content records gain the section without a database migration.
        await store.models.content.updateOne({ key: "primary" }, { $unset: { "published.enabled.certificates": 1 } });
        assert.equal((await publicPortfolio()).content.enabled.certificates, true);
      } finally {
        media.client = original;
        if (cdn === undefined) delete process.env.R2_PUBLIC_BASE_URL; else process.env.R2_PUBLIC_BASE_URL = cdn;
      }
    });
    await t.test(
      "concurrent content saves allow exactly one revision",
      async () => {
        const p = (await agent.get("/api/v1/admin/profile")).body;
        const body = { revision: p.revision, data: p.data };
        const results = await Promise.all([
          auth(agent.put("/api/v1/admin/profile")).send(body),
          auth(agent.put("/api/v1/admin/profile")).send(body),
        ]);
        assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
        await seed(store);
        assert.equal(
          (await store.models.profile.findOne({ key: "primary" }).lean()).data
            .role.en,
          "Test role",
        );
      },
    );
    await t.test(
      "password change revokes every session; new login/logout works",
      async () => {
        await auth(agent.post("/api/v1/admin/auth/change-password"))
          .send({
            currentPassword: password,
            newPassword: "Changed-Password-123!",
          })
          .expect(201);
        await agent.get("/api/v1/admin/auth/me").expect(401);
        assert.equal(await store.models.sessions.countDocuments(), 0);
        const logged = await agent
          .post("/api/v1/admin/auth/login")
          .set("Origin", process.env.ADMIN_ORIGIN!)
          .send({
            email: "owner@example.test",
            password: "Changed-Password-123!",
          })
          .expect(201);
        csrf = logged.body.csrf;
        await auth(agent.post("/api/v1/admin/auth/logout")).expect(201);
        await agent.get("/api/v1/admin/auth/me").expect(401);
      },
    );
  } finally {
    await app.close();
    await mongo.stop();
  }
});
