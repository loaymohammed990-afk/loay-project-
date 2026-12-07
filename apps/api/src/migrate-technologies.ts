import { createHash } from "node:crypto";
import { Store } from "./store";
import { technologyEntries } from "./technologies";
import { projectSchema, skillsSchema } from "./validation";

// Run before accepting requests. Write the catalog first so interrupted runs can
// safely resume without leaving project references pointing at missing items.
export async function migrateTechnologies(store: Store) {
  const projects = await store.models.projects.find({ $or: [
    { "data.technologies": { $exists: true } },
    { "published.technologies": { $exists: true } },
  ] }).lean();
  if (!projects.length) return;
  const skills = await store.models["skill-groups"].findOne({ key: "primary" }).lean();
  if (!skills) throw new Error("Technology migration requires the skills catalog");
  const catalogs: any = { data: structuredClone(skills.data), published: structuredClone(skills.published) };
  const normalize = (s: string) => s.trim().toLowerCase();
  const changes: any[] = [];
  for (const project of projects) {
    const update: any = {};
    for (const snapshot of ["data", "published"]) {
      const original = project[snapshot];
      if (!original || !Object.hasOwn(original, "technologies")) continue;
      const catalog = catalogs[snapshot];
      if (!catalog) throw new Error("Technology migration requires a matching skills snapshot");
      const ids = (original.technologies || []).map((label: string) => {
        const existing = technologyEntries(catalog).find(t => normalize(t.label) === normalize(label));
        if (existing) return existing.id;
        let group = catalog.groups.find((g: any) => g.id.startsWith("imported-technologies") && g.items.length < 50);
        if (!group) {
          const used = new Set(catalog.groups.map((g: any) => g.id));
          let id = "imported-technologies", n = 1;
          while (used.has(id)) id = `imported-technologies-${++n}`;
          group = { id, title: { ar: "تقنيات المشاريع السابقة", en: "Imported project technologies" },
            items: [], sortOrder: catalog.groups.length, isVisible: true };
          catalog.groups.push(group);
        }
        const id = `tech-${createHash("sha256").update(normalize(label)).digest("hex").slice(0, 20)}`;
        group.items.push({ id, label, imageMediaId: null, sortOrder: group.items.length, isVisible: true });
        return `${group.id}/${id}`;
      });
      const { technologies: _legacy, ...rest } = original;
      update[snapshot] = projectSchema.parse({ ...rest, technologyIds: [...new Set([...(original.technologyIds || []), ...ids])] });
    }
    changes.push({ key: project.key, revision: project.revision, update });
  }
  const catalogUpdate: any = { data: skillsSchema.parse(catalogs.data) };
  if (catalogs.published) catalogUpdate.published = skillsSchema.parse(catalogs.published);
  const result = await store.models["skill-groups"].updateOne(
    { key: "primary", revision: skills.revision }, { $set: catalogUpdate, $inc: { revision: 1 } },
  );
  if (!result.matchedCount) throw new Error("Technology migration revision conflict");
  for (const change of changes) {
    const result = await store.models.projects.updateOne(
      { key: change.key, revision: change.revision }, { $set: change.update, $inc: { revision: 1 } },
    );
    if (!result.matchedCount) throw new Error("Technology migration revision conflict");
  }
}
