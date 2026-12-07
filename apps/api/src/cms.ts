import {
  Injectable,
  Inject,
  NotFoundException,
  ConflictException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { Store } from "./store";
import { schemas, saveSchema, revisionSchema } from "./validation";
import { z } from "zod";
import { mediaPublicUrl } from "./storage";
export const singleton = ["profile", "content", "skill-groups", "settings"];
export const resources = [...singleton, "projects", "services", "certificates", "experiences"];
export function publicFields(kind: string, d: any): any {
  if (!d) return undefined;
  if (kind === "experiences")
    return { id: d.id, title: d.title, organization: d.organization,
      location: d.location, description: d.description,
      startDate: d.startDate, endDate: d.endDate, isCurrent: d.isCurrent };
  if (kind === "certificates")
    return {
      id: d.id,
      title: d.title,
      issuer: d.issuer,
      issuedAt: d.issuedAt,
      credentialId: d.credentialId,
      credentialUrl: d.credentialUrl,
    };
  if (kind === "projects")
    return {
      id: d.id,
      name: d.name,
      category: d.category,
      description: d.description,
      details: d.details,
      image: d.image,
      illustrative: d.illustrative,
      technologies: d.technologies,
      role: d.role,
      demo: d.demo,
      repository: d.repository,
      isFeatured: d.isFeatured,
    };
  if (kind === "services")
    return {
      id: d.id,
      title: d.title,
      description: d.description,
      icon: d.icon,
    };
  if (kind === "profile")
    return {
      name: d.name,
      initials: d.initials,
      role: d.role,
      education: d.education,
      email: d.showEmail ? d.email : "",
      phone: d.showPhone && d.phoneConfirmed ? d.phone : "",
      github: d.github,
      whatsapp: d.showWhatsapp && d.phoneConfirmed ? d.whatsapp : "",
      linkedin: d.linkedin,
    };
  return d;
}
@Injectable()
export class Cms {
  constructor(@Inject(Store) readonly store: Store) {}
  model(kind: string) {
    if (!resources.includes(kind)) throw new NotFoundException();
    return this.store.models[kind];
  }
  async references(d: any) {
    for (const field of [
      "portraitMediaId",
      "cvMediaId",
      "certificateMediaId",
      "coverMediaId",
      "ogImageMediaId",
      "galleryMediaIds",
    ]) {
      const ids = Array.isArray(d[field])
        ? d[field]
        : d[field]
          ? [d[field]]
          : [];
      for (const id of ids) {
        const m = await this.store.models.media
          .findOne({ _id: id, status: "ready" })
          .lean();
        if (!m) throw new UnprocessableEntityException("Media is not ready");
        if (
          ["cvMediaId", "certificateMediaId"].includes(field)
            ? m.mimeType !== "application/pdf"
            : m.mimeType === "application/pdf"
        )
          throw new UnprocessableEntityException("Incorrect media type");
      }
    }
  }
  validatePublish(kind: string, d: any) {
    const pairs =
      kind === "projects"
        ? [d.name, d.description]
        : kind === "experiences"
          ? [d.title, d.organization, d.description]
        : kind === "certificates"
          ? [d.title, d.issuer]
          : kind === "services"
            ? [d.title, d.description]
            : kind === "profile"
              ? [d.name, d.role, d.education]
              : [];
    if (pairs.some((p) => !p.ar.trim() || !p.en.trim()))
      throw new UnprocessableEntityException(
        "Both languages are required to publish",
      );
    if (
      kind === "content" &&
      Object.values(d.ar).some((v: any) => typeof v === "string" && !v.trim())
    )
      throw new UnprocessableEntityException(
        "Arabic editorial content required",
      );
    if (
      kind === "content" &&
      Object.values(d.en).some((v: any) => typeof v === "string" && !v.trim())
    )
      throw new UnprocessableEntityException(
        "English editorial content required",
      );
    if (kind === "projects" && !d.coverMediaId && !d.image)
      throw new UnprocessableEntityException("Project cover required");
  }
  async save(kind: string, id: string, body: any, actor: string) {
    return this.store.exclusive(() => this.saveLocked(kind, id, body, actor));
  }
  private async saveLocked(kind: string, id: string, body: any, actor: string) {
    const model = this.model(kind),
      b = saveSchema.parse(body),
      data = schemas[kind].parse(b.data);
    if (!singleton.includes(kind) && data.id !== id)
      throw new UnprocessableEntityException("Slug is immutable");
    await this.references(data);
    if (b.publish) this.validatePublish(kind, data);
    const update: any = { data, $inc: { revision: 1 } };
    if (b.publish) {
      update.published = data;
      update.status = "published";
      update.publishedAt = new Date();
    }
    const saved = await model
      .findOneAndUpdate({ key: id, revision: b.revision }, update, {
        new: true,
        runValidators: true,
      })
      .lean();
    if (!saved)
      throw new ConflictException("Revision conflict; reload before saving");
    await this.store.audit(
      actor,
      b.publish ? "publish" : "save-draft",
      `${kind}/${id}`,
    );
    return saved;
  }
  async create(kind: string, body: any, actor: string) {
    return this.store.exclusive(() => this.createLocked(kind, body, actor));
  }
  private async createLocked(kind: string, body: any, actor: string) {
    if (!["projects", "services", "certificates", "experiences"].includes(kind)) throw new NotFoundException();
    const envelope = z.object({ data: z.unknown() }).strict().parse(body);
    const data = schemas[kind].parse(envelope.data);
    await this.references(data);
    const saved = await this.model(kind).create({ key: data.id, data });
    await this.store.audit(actor, "create", `${kind}/${data.id}`);
    return saved;
  }
  async transition(
    kind: string,
    id: string,
    action: string,
    body: any,
    actor: string,
  ) {
    return this.store.exclusive(() =>
      this.transitionLocked(kind, id, action, body, actor),
    );
  }
  private async transitionLocked(
    kind: string,
    id: string,
    action: string,
    body: any,
    actor: string,
  ) {
    if (!["projects", "services", "certificates", "experiences"].includes(kind)) throw new NotFoundException();
    const { revision } = revisionSchema.parse(body),
      model = this.model(kind),
      doc = await model.findOne({ key: id, revision }).lean();
    if (!doc) throw new ConflictException("Revision conflict");
    if (action === "publish") {
      await this.references(doc.data);
      this.validatePublish(kind, doc.data);
    }
    const update: any = {
      $inc: { revision: 1 },
      status:
        action === "publish"
          ? "published"
          : action === "archive"
            ? "archived"
            : "draft",
    };
    if (action === "publish") {
      update.published = doc.data;
      update.publishedAt = doc.publishedAt || new Date();
    } else update.$unset = { published: 1 };
    const result = await model
      .findOneAndUpdate({ key: id, revision }, update, {
        new: true,
        runValidators: true,
      })
      .lean();
    if (!result) throw new ConflictException("Revision conflict");
    await this.store.audit(actor, action, `${kind}/${id}`);
    return result;
  }
  async mediaUrl(id?: string) {
    if (!id) return undefined;
    const m = await this.store.models.media
      .findOne({ _id: id, status: "ready" })
      .lean();
    return mediaPublicUrl(m);
  }
  async project(d: any) {
    const p = publicFields("projects", d);
    if (d.coverMediaId) p.image = await this.mediaUrl(d.coverMediaId);
    p.gallery = await Promise.all(
      (d.galleryMediaIds || []).map((id: string) => this.mediaUrl(id)),
    );
    return p;
  }
  async portfolio() {
    const published = async (k: string) =>
      (
        await this.model(k)
          .findOne({ key: "primary", status: "published" })
          .lean()
      )?.published;
    const [p, c, s, skills, projects, services, experiences, certificates] = await Promise.all([
      published("profile"),
      published("content"),
      published("settings"),
      published("skill-groups"),
      this.model("projects")
        .find({ status: "published", published: { $exists: true } })
        .lean(),
      this.model("services")
        .find({ status: "published", published: { $exists: true } })
        .lean(),
      this.model("experiences")
        .find({ status: "published", published: { $exists: true } })
        .lean(),
      this.model("certificates")
        .find({ status: "published", published: { $exists: true } })
        .lean(),
    ]);
    if (!p || !c || !s || !skills)
      throw new NotFoundException("Published content unavailable; run seed");
    const profile = publicFields("profile", p);
    profile.portrait = await this.mediaUrl(p.portraitMediaId);
    profile.cv = await this.mediaUrl(p.cvMediaId);
    const sort = (a: any, b: any) =>
      (a.published.sortOrder || 0) - (b.published.sortOrder || 0);
    return {
      profile,
      content: { ...c, enabled: { experiences: true, certificates: true, ...c.enabled } },
      settings: {
        ...s,
        ogImage: await this.mediaUrl(s.ogImageMediaId),
        ogImageMediaId: undefined,
      },
      skillGroups: skills.groups
        .filter((g: any) => g.isVisible)
        .sort((a: any, b: any) => a.sortOrder - b.sortOrder)
        .map((g: any) => ({
          id: g.id,
          title: g.title,
          items: g.items
            .filter((s: any) => s.isVisible)
            .sort((a: any, b: any) => a.sortOrder - b.sortOrder)
            .map((s: any) => s.label),
        })),
      projects: await Promise.all(
        projects.sort(sort).map((d: any) => this.project(d.published)),
      ),
      services: services
        .filter((d: any) => d.published.isVisible)
        .sort(sort)
        .map((d: any) => publicFields("services", d.published)),
      experiences: experiences
        .filter((d: any) => d.published.isVisible)
        .sort(sort)
        .map((d: any) => publicFields("experiences", d.published)),
      certificates: await Promise.all(certificates
        .filter((d: any) => d.published.isVisible)
        .sort(sort)
        .map(async (d: any) => ({
          ...publicFields("certificates", d.published),
          image: await this.mediaUrl(d.published.coverMediaId),
          document: await this.mediaUrl(d.published.certificateMediaId),
        }))),
    };
  }
}
