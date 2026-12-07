import "reflect-metadata";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { createApp } from "../src/app";
import { Store } from "../src/store";
import { Cms } from "../src/cms";
import { Media } from "../src/media";
import { seed } from "../src/seed";
import { migrateTechnologies } from "../src/migrate-technologies";
import { serializeError } from "../src/errors";

test("technology images, project relations and legacy migration with MongoDB", async t => {
  const mongo = await MongoMemoryServer.create();
  Object.assign(process.env, { NODE_ENV: "test", MONGODB_URI: mongo.getUri(),
    SESSION_SECRET: randomBytes(40).toString("hex"), ADMIN_ORIGIN: "http://localhost:5174",
    WEB_ORIGIN: "http://localhost:5173", R2_PUBLIC_BASE_URL: "https://cdn.example.test" });
  const app = await createApp();
  const store = app.get(Store), cms = app.get(Cms);
  const failure = (code: string) => (e: any) => serializeError(e).body.code === code;
  try {
    await seed(store);
    const original = await store.models["skill-groups"].findOne({ key: "primary" }).lean();
    let skills = original;
    const group = skills.data.groups[0], item = group.items[0];
    const id = `${group.id}/${item.id}`;
    const media = await store.models.media.create({ key: `other/${randomUUID()}.webp`,
      kind: "other", mimeType: "image/webp", storageProvider: "r2", status: "ready" });
    const mediaId = String(media._id);
    await t.test("image references validate recursively and remain private until published", async () => {
      const invalid = structuredClone(skills.data);
      invalid.groups[0].items[0].imageMediaId = "a".repeat(24);
      await assert.rejects(() => cms.save("skill-groups", "primary", { revision: skills.revision, data: invalid }, "owner"), failure("MEDIA_NOT_READY"));
      const pdf = await store.models.media.create({ key: "cv/test.pdf", mimeType: "application/pdf", status: "ready" });
      invalid.groups[0].items[0].imageMediaId = String(pdf._id);
      await assert.rejects(() => cms.save("skill-groups", "primary", { revision: skills.revision, data: invalid }, "owner"), failure("MEDIA_TYPE_MISMATCH"));
      const data = structuredClone(skills.data);
      data.groups[0].items[0].imageMediaId = mediaId;
      skills = await cms.save("skill-groups", "primary", { revision: skills.revision, data }, "owner");
      assert.equal((await cms.portfolio()).skillGroups[0].items[0].image, undefined);
      await assert.rejects(() => app.get(Media).remove(mediaId, "owner"), failure("MEDIA_IN_USE"));
      skills = await cms.save("skill-groups", "primary", { revision: skills.revision, data, publish: true }, "owner");
      assert.match((await cms.portfolio()).skillGroups[0].items[0].image!, /^https:\/\/cdn.example.test\//);
    });
    await t.test("hero selection is ordered, limited to seven and only exposes published visible images", async () => {
      const previous = skills.data;
      const data = structuredClone(previous);
      const ids: string[] = data.groups.flatMap((g: any) => g.items.map((item: any) => `${g.id}/${item.id}`));
      const save = (heroTechnologyIds: string[], publish = true) =>
        cms.save("skill-groups", "primary", { revision: skills.revision, data: { ...data, heroTechnologyIds }, publish }, "owner");
      for (const invalid of [ids.slice(0, 8), [id, id], ["missing/item"]])
        await assert.rejects(() => save(invalid), failure("VALIDATION_ERROR"));
      for (const item of data.groups.flatMap((g: any) => g.items)) item.imageMediaId = mediaId;
      const selected = ids.slice(0, 7).reverse();
      skills = await save(selected, false);
      assert.deepEqual((await cms.portfolio()).heroTechnologies, []);
      skills = await save(selected);
      const visible = (await cms.portfolio()).heroTechnologies;
      assert.deepEqual(visible.map((t: any) => t.id), selected);
      assert.ok(visible.every((t: any) => t.image && !t.imageMediaId));
      data.groups[1].isVisible = false;
      data.groups[0].items[1].isVisible = false;
      data.groups[0].items[2].imageMediaId = null;
      skills = await save(selected);
      assert.deepEqual((await cms.portfolio()).heroTechnologies.map((t: any) => t.id), [ids[3], id]);
      skills = await cms.save("skill-groups", "primary", { revision: skills.revision, data: previous, publish: true }, "owner");
    });
    let project: any;
    await t.test("projects reject free text, unknown IDs and duplicate IDs", async () => {
      const template = (await store.models.projects.findOne({ key: "al-wassabi" }).lean()).data;
      const data = { ...template, id: "related-project", technologyIds: [id] };
      await assert.rejects(() => cms.create("projects", { data: { ...data, technologies: ["HTML5"] } }, "owner"), failure("VALIDATION_ERROR"));
      await assert.rejects(() => cms.create("projects", { data: { ...data, technologyIds: ["missing/item"] } }, "owner"), failure("TECHNOLOGY_UNAVAILABLE"));
      await assert.rejects(() => cms.create("projects", { data: { ...data, technologyIds: [id, id] } }, "owner"), failure("VALIDATION_ERROR"));
      project = await cms.create("projects", { data }, "owner");
      project = await cms.transition("projects", project.key, "publish", { revision: project.revision }, "owner");
      const publicProject = (await request(app.getHttpServer()).get("/api/v1/public/projects/related-project").expect(200)).body;
      assert.deepEqual(publicProject.technologyIds, [id]);
      assert.equal(publicProject.technologies[0].id, id);
      assert.equal(publicProject.technologies[0].label, item.label);
      assert.ok(publicProject.technologies[0].image);
      assert.equal(publicProject.technologies[0].imageMediaId, undefined);
    });
    await t.test("renames and images propagate, hidden technologies are omitted, deletion is blocked", async () => {
      const data = structuredClone(skills.data);
      data.groups[0].items[0].label = "Renamed HTML";
      skills = await cms.save("skill-groups", "primary", { revision: skills.revision, data, publish: true }, "owner");
      assert.equal((await cms.project(project.published)).technologies[0].label, "Renamed HTML");
      const removed = structuredClone(data); removed.groups[0].items.shift();
      await assert.rejects(() => cms.save("skill-groups", "primary", { revision: skills.revision, data: removed, publish: true }, "owner"), failure("TECHNOLOGY_IN_USE"));
      data.groups[0].items[0].isVisible = false;
      skills = await cms.save("skill-groups", "primary", { revision: skills.revision, data, publish: true }, "owner");
      assert.deepEqual((await cms.project(project.published)).technologies, []);
      data.groups[0].items[0].isVisible = true;
      data.groups[0].items[0].imageMediaId = null;
      skills = await cms.save("skill-groups", "primary", { revision: skills.revision, data, publish: false }, "owner");
      await assert.rejects(() => app.get(Media).remove(mediaId, "owner"), failure("MEDIA_IN_USE"));
      skills = await cms.save("skill-groups", "primary", { revision: skills.revision, data, publish: true }, "owner");
      assert.equal((await cms.project(project.published)).technologies[0].image, undefined);
    });
    await t.test("a draft-only technology cannot be published in a project", async () => {
      const data = structuredClone(skills.data);
      data.groups[0].items.push({ id: "draft-only", label: "Draft", isVisible: true, sortOrder: 10 });
      skills = await cms.save("skill-groups", "primary", { revision: skills.revision, data }, "owner");
      const draft = await cms.create("projects", { data: { ...project.data, id: "draft-tech-project", technologyIds: [`${group.id}/draft-only`] } }, "owner");
      await assert.rejects(() => cms.transition("projects", draft.key, "publish", { revision: draft.revision }, "owner"), failure("TECHNOLOGY_UNAVAILABLE"));
    });
    await t.test("legacy labels become stable relations, preserving unmatched labels and both snapshots", async () => {
      const base = { ...project.data, id: "legacy-project" };
      delete base.technologyIds;
      await store.models.projects.collection.insertOne({ key: "legacy-project", revision: 0, status: "published",
        data: { ...base, technologies: ["React", "Legacy Tool"] },
        published: { ...base, technologies: ["React", "Legacy Tool"] } });
      await migrateTechnologies(store);
      const migrated = await store.models.projects.findOne({ key: "legacy-project" }).lean();
      assert.equal(migrated.data.technologies, undefined);
      assert.equal(migrated.data.technologyIds.length, 2);
      const pub = await cms.project(migrated.published);
      assert.deepEqual(pub.technologies.map((t: any) => t.label), ["React", "Legacy Tool"]);
      await migrateTechnologies(store);
      assert.equal((await store.models.projects.findOne({ key: "legacy-project" }).lean()).revision, migrated.revision);
    });
  } finally { await app.close(); await mongo.stop(); }
});
