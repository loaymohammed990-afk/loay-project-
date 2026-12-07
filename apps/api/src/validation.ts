import { z } from "zod";
import {
  IsEmail,
  IsString,
  Length,
  MaxLength,
  IsIn,
  IsOptional,
} from "class-validator";

const text = z
  .string()
  .max(6000)
  .refine((s) => !/[<>\u0000]/.test(s), "Plain text only");
const short = text.pipe(z.string().max(300));
export const localized = z.object({ ar: text, en: text }).strict();
const url = z.union([
  z.literal(""),
  z
    .string()
    .url()
    .max(2048)
    .refine((s) => {
      const u = new URL(s);
      return u.protocol === "https:" && !u.username && !u.password;
    }, "HTTPS only"),
]);
const mediaId = z
  .string()
  .regex(/^[a-f0-9]{24}$/)
  .nullable()
  .optional();
const key = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase English letters, numbers and hyphens, for example my-project')
  .max(100);
export const icons = [
  "code",
  "figma",
  "phone",
  "globe",
  "dashboard",
  "sparkles",
] as const;
export const profileSchema = z
  .object({
    name: localized,
    initials: short,
    role: localized,
    education: localized,
    email: z.string().email().max(254),
    phone: z.union([z.literal(""), z.string().regex(/^\+[1-9]\d{7,14}$/)]),
    github: url,
    whatsapp: url,
    linkedin: url.optional(),
    portraitMediaId: mediaId,
    cvMediaId: mediaId,
    showEmail: z.boolean().default(true),
    showPhone: z.boolean().default(true),
    showWhatsapp: z.boolean().default(true),
    phoneConfirmed: z.boolean().default(false),
    englishNameConfirmed: z.boolean().default(false),
  })
  .strict();
const technologyIds = (limit: number) =>
  z.array(z.string().max(201).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*\/[a-z0-9]+(?:-[a-z0-9]+)*$/)).max(limit).default([])
    .refine(ids => new Set(ids).size === ids.length, "Duplicate technology");
export const projectSchema = z
  .object({
    id: key,
    name: localized,
    category: z.enum(["project", "training"]),
    description: localized,
    image: z
      .string()
      .regex(/^\/projects\/[a-z0-9-]+\.svg$/)
      .optional(),
    illustrative: z.boolean(),
    technologyIds: technologyIds(40),
    role: localized.optional(),
    details: localized.optional(),
    clientName: short.optional(),
    demo: url.optional(),
    repository: url.optional(),
    coverMediaId: mediaId,
    galleryMediaIds: z
      .array(z.string().regex(/^[a-f0-9]{24}$/))
      .max(20)
      .default([]),
    isFeatured: z.boolean().default(false),
    sortOrder: z.number().int().min(0).default(0),
  })
  .strict();
export const experienceSchema = z.object({
  id: key, title: localized, organization: localized,
  location: localized.default({ ar: "", en: "" }), description: localized,
  startDate: z.iso.date(),
  endDate: z.union([z.literal(""), z.iso.date()]).default(""),
  isCurrent: z.boolean().default(false),
  sortOrder: z.number().int().min(0).default(0),
  isVisible: z.boolean().default(true),
}).strict().superRefine((d, ctx) => {
  if (d.isCurrent && d.endDate)
    ctx.addIssue({ code: "custom", path: ["endDate"], message: "Current experience must have no end date" });
  if (!d.isCurrent && !d.endDate)
    ctx.addIssue({ code: "custom", path: ["endDate"], message: "End date required unless current" });
  if (d.endDate && d.endDate < d.startDate)
    ctx.addIssue({ code: "custom", path: ["endDate"], message: "End date must follow start date" });
});
export const certificateSchema = z
  .object({
    id: key,
    title: localized,
    issuer: localized,
    issuedAt: z.union([z.literal(""), z.iso.date()]).default(""),
    credentialId: short.default(""),
    credentialUrl: url.default(""),
    coverMediaId: mediaId,
    certificateMediaId: mediaId,
    sortOrder: z.number().int().min(0).default(0),
    isVisible: z.boolean().default(true),
  })
  .strict();
export const serviceSchema = z
  .object({
    id: key,
    icon: z.enum(icons),
    title: localized,
    description: localized,
    sortOrder: z.number().int().min(0).default(0),
    isVisible: z.boolean().default(true),
    contactAnchor: z.literal("#contact").default("#contact"),
  })
  .strict();
export const skillsSchema = z
  .object({
    heroTechnologyIds: technologyIds(7),
    groups: z
      .array(
        z
          .object({
            id: key,
            title: localized,
            items: z.array(z.object({id:key,label:short,imageMediaId:mediaId.default(null),sortOrder:z.number().int().min(0).default(0),isVisible:z.boolean().default(true)}).strict()).max(50),
            sortOrder: z.number().int().min(0).default(0),
            isVisible: z.boolean().default(true),
          })
          .strict(),
      )
      .max(30),
  })
  .strict()
  .superRefine((v, c) => {
    const ids = new Set(v.groups.flatMap(g => g.items.map(item => `${g.id}/${item.id}`)));
    if (v.heroTechnologyIds.some(id => !ids.has(id)))
      c.addIssue({ code: "custom", path: ["heroTechnologyIds"], message: "Unknown hero technology" });
    if (new Set(v.groups.map((g) => g.id)).size !== v.groups.length)
      c.addIssue({ code: "custom", message: "Duplicate group id" });
    for(const g of v.groups)if(new Set(g.items.map(s=>s.id)).size!==g.items.length)c.addIssue({code:'custom',message:`Duplicate skill id in ${g.id}`});
  });
export const editorialKeys = [
  "hello",
  "headline",
  "headlineAccent",
  "intro",
  "interest",
  "detailNote",
  "aboutTag",
  "aboutTitle",
  "aboutAccent",
  "aboutIntro",
  "aboutQuote",
  "bio",
  "bioMore",
  "experienceValue",
  "projectsTag",
  "projectsTitle",
  "projectsAccent",
  "projectsIntro",
  "projectNote",
  "skillsTag",
  "skillsTitle",
  "skillsAccent",
  "skillsIntro",
  "toolQuote",
  "toolNote",
  "servicesTag",
  "servicesTitle",
  "servicesAccent",
  "servicesIntro",
  "process",
  "steps",
  "contactTag",
  "contactTitle",
  "contactAccent",
  "contactIntro",
  "formTitle",
  "formIntro",
  "rights",
] as const;
const editorial = z
  .object(
    Object.fromEntries(
      editorialKeys.map((k) => [
        k,
        k === "steps" ? z.array(short).length(4) : text,
      ]),
    ),
  )
  .strict();
export const contentSchema = z
  .object({
    ar: editorial,
    en: editorial,
    enabled: z
      .object({
        home: z.boolean(),
        about: z.boolean(),
        projects: z.boolean(),
        skills: z.boolean(),
        certificates: z.boolean().default(true),
        experiences: z.boolean().default(true),
        services: z.boolean(),
        contact: z.boolean(),
      })
      .strict(),
  })
  .strict();
export const settingsSchema = z
  .object({
    siteTitle: localized,
    siteDescription: localized,
    siteOrigin: url,
    ogImageMediaId: mediaId,
    robotsIndexingEnabled: z.boolean(),
    defaultLocale: z.enum(["ar", "en"]),
    defaultTheme: z.enum(["dark", "light"]),
    themePreset: z.enum(["original", "blue"]).default("original"),
  })
  .strict();
export const schemas: Record<string, z.ZodType<any>> = {
  profile: profileSchema,
  content: contentSchema,
  "skill-groups": skillsSchema,
  settings: settingsSchema,
  projects: projectSchema,
  certificates: certificateSchema,
  experiences: experienceSchema,
  services: serviceSchema,
};
export const saveSchema = z
  .object({
    revision: z.number().int().min(0),
    data: z.unknown(),
    publish: z.boolean().optional(),
  })
  .strict();
export const revisionSchema = z
  .object({ revision: z.number().int().min(0) })
  .strict();
export const contactSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    email: z.string().email().max(254),
    message: z.string().trim().min(10).max(3000),
    locale: z.enum(["ar", "en"]).default("ar"),
    website: z.string().max(200).optional(),
  })
  .strict();
export class ContactDto {
  @IsString() @Length(2, 80) name!: string;
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @Length(10, 3000) message!: string;
  @IsOptional() @IsIn(["ar", "en"]) locale?: string;
  @IsOptional() @IsString() @MaxLength(200) website?: string;
}
export const loginSchema = z
  .object({
    email: z.string().email().max(254),
    password: z.string().min(1).max(200),
  })
  .strict();
export const strongPassword = z
  .string()
  .min(14)
  .max(200)
  .regex(/[a-z]/)
  .regex(/[A-Z]/)
  .regex(/[0-9]/)
  .regex(/[^a-zA-Z0-9]/);
export const passwordSchema = z
  .object({ currentPassword: z.string().max(200), newPassword: strongPassword })
  .strict();
