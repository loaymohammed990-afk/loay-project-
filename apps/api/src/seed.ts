import fs from "node:fs";
import path from "node:path";
import { Store } from "./store";
import { schemas, editorialKeys } from "./validation";
import { migrateTechnologies } from "./migrate-technologies";
export async function seed(store: Store) {
  const root = path.resolve(__dirname, "../../../");
  const data = JSON.parse(
    fs.readFileSync(path.join(root, "src/data/portfolio.json"), "utf8"),
  );
  const translations = JSON.parse(
    fs.readFileSync(path.join(root, "src/data/i18n.json"), "utf8"),
  );
  const content: any = {
    enabled: {
      home: true,
      about: true,
      projects: true,
      skills: true,
      certificates: true,
      experiences: true,
      services: true,
      contact: true,
    },
  };
  for (const lang of ["ar", "en"])
    content[lang] = Object.fromEntries(
      editorialKeys.map((k) => [k, translations[lang][k]]),
    );
  const profile = { ...data.profile };
  delete profile.portrait;
  delete profile.cv;
  const rows: Record<string, any[]> = {
    profile: [
      {
        ...profile,
        portraitMediaId: null,
        cvMediaId: null,
        phoneConfirmed: false,
        englishNameConfirmed: false,
      },
    ],
    content: [content],
    settings: [
      {
        siteTitle: {
          ar: `${profile.name.ar} — ${profile.role.ar}`,
          en: `${profile.name.en} — ${profile.role.en}`,
        },
        siteDescription: {
          ar: translations.ar.intro,
          en: translations.en.intro,
        },
        siteOrigin: "",
        ogImageMediaId: null,
        robotsIndexingEnabled: false,
        defaultLocale: "ar",
        defaultTheme: "dark",
        themePreset: "original",
      },
    ],
    "skill-groups": [
      {
        groups: data.skillGroups.map((g: any, i: number) => ({
          ...g,
          items:g.items.map((label:string,j:number)=>({id:`${g.id}-${j+1}`,label,sortOrder:j,isVisible:true})),
          sortOrder: i,
          isVisible: true,
        })),
      },
    ],
    projects: data.projects.map((p: any, i: number) => {
      const { technologies, ...rest } = p;
      const technologyIds = (technologies || []).map((label: string) => {
        for (const group of data.skillGroups) {
          const index = group.items.indexOf(label);
          if (index >= 0) return `${group.id}/${group.id}-${index + 1}`;
        }
        throw new Error(`Unknown seed technology: ${label}`);
      });
      return { ...rest, technologyIds, sortOrder: i };
    }),
    services: data.services.map((s: any, i: number) => ({
      ...s,
      sortOrder: i,
    })),
  };
  for (const [kind, items] of Object.entries(rows))
    for (const input of items) {
      const d = schemas[kind].parse(input);
      await store.models[kind].updateOne(
        { key: d.id || "primary" },
        {
          $setOnInsert: {
            data: d,
            published: d,
            status: "published",
            revision: 0,
            publishedAt: new Date(),
          },
        },
        { upsert: true, runValidators: true },
      );
    }
  await migrateTechnologies(store);
}
