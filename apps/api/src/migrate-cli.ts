import "reflect-metadata";
import dotenv from "dotenv";
import mongoose from "mongoose";
import fs from "node:fs/promises";
import path from "node:path";
import { Store } from "./store";
import { migrateTechnologies } from "./migrate-technologies";
import { technologyEntries } from "./technologies";

async function run() {
  // Explicitly target the API .env, regardless of the shell's working directory.
  const apiRoot = path.resolve(__dirname, "..");
  const env = dotenv.config({ path: path.join(apiRoot, ".env"), override: true });
  if (env.error || !process.env.MONGODB_URI) throw new Error("Missing API .env database configuration");
  const connection = await mongoose.createConnection(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 }).asPromise();
  try {
    const store = new Store(connection);
    const collections: any = {};
    for (const name of ["skill_groups", "projects"])
      collections[name] = await connection.collection(name).find({}).toArray();
    const directory = path.resolve(apiRoot, "../../qa/backups");
    await fs.mkdir(directory, { recursive: true });
    const backup = path.join(directory, `technologies-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
    await fs.writeFile(backup, mongoose.mongo.BSON.EJSON.stringify({ database: connection.name, collections }, { relaxed: false }), { flag: "wx" });
    console.log(`Backup saved: ${backup}`);
    console.log(`Before: ${collections.projects.length} projects; ${collections.projects.filter((p: any) =>
      [p.data, p.published].some(d => d && Object.hasOwn(d, "technologies"))).length} require migration`);
    await migrateTechnologies(store);
    const skills = await store.models["skill-groups"].findOne({ key: "primary" }).lean();
    const projects = await store.models.projects.find({}).lean();
    for (const snapshot of ["data", "published"]) {
      const ids = new Set(technologyEntries(skills?.[snapshot]).map(t => t.id));
      for (const project of projects) {
        const data = project[snapshot];
        if (!data) continue;
        if (Object.hasOwn(data, "technologies") || data.technologyIds?.some((id: string) => !ids.has(id)))
          throw new Error("Post-migration relationship verification failed");
      }
    }
    if (projects.length !== collections.projects.length) throw new Error("Project count changed during migration");
    console.log(`Migration verified: ${projects.length} projects; ${technologyEntries(skills?.data).length} technologies; no legacy fields or missing references`);
  } finally { await connection.close(); }
}
void run().catch(() => {
  console.error("Migration failed. Check API .env connectivity and the saved backup. No credentials are logged.");
  process.exitCode = 1;
});
