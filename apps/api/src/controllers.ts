import {
  Body,
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Param,
  Query,
  Req,
  Res,
  UseGuards,
  Inject,
  NotFoundException,
  ForbiddenException,
  UnauthorizedException,
  UseInterceptors,
  UploadedFile,
  ServiceUnavailableException,
  StreamableFile,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { Request, Response } from "express";
import { z } from "zod";
import argon2 from "argon2";
import { Store } from "./store";
import { Cms, singleton } from "./cms";
import { Media } from "./media";
import { storageProvider, mediaPublicUrl } from "./storage";
import {
  OwnerGuard,
  cookieName,
  cookieOptions,
  token,
  hashToken,
} from "./auth";
import {
  ContactDto,
  contactSchema,
  loginSchema,
  passwordSchema,
} from "./validation";

@Controller()
export class PublicController {
  constructor(
    @Inject(Store) private store: Store,
    @Inject(Cms) private cms: Cms,
    @Inject(Media) private media: Media,
  ) {}
  @Get("public/media/:kind/:filename") async localMedia(
    @Param("kind") kind: string,
    @Param("filename") filename: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const file = await this.media.localFile(kind, filename);
    res.setHeader("Cache-Control", "public,max-age=86400");
    res.setHeader("X-Content-Type-Options", "nosniff");
    // Public web and admin run on separate approved origins/ports.
    res.setHeader('Cross-Origin-Resource-Policy','cross-origin');
    if (file.mimeType === "application/pdf")
      res.setHeader("Content-Security-Policy", "sandbox; default-src 'none'");
    return new StreamableFile(file.buffer, {
      type: file.mimeType,
      disposition: "inline",
    });
  }
  @Get("health") health() {
    if (this.store.connection.readyState !== 1)
      throw new ServiceUnavailableException("Unavailable");
    return {
      status: this.store.connection.readyState === 1 ? "ok" : "unavailable",
    };
  }
  @Get("public/portfolio") async portfolio(
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader("Cache-Control", "no-store");
    return this.cms.portfolio();
  }
  @Get("public/projects/:slug") async project(@Param("slug") slug: string) {
    const d = await this.store.models.projects
      .findOne({ key: slug, status: "published", published: { $exists: true } })
      .lean();
    if (!d) throw new NotFoundException();
    return this.cms.project(d.published);
  }
  @Post("public/contact") async contact(@Body() input: ContactDto) {
    const b = contactSchema.parse(input);
    if (b.website)
      throw new ForbiddenException("Unable to accept this message");
    await this.store.models.messages.create({
      name: b.name,
      email: b.email,
      message: b.message,
      locale: b.locale,
    });
    return { received: true };
  }
}

@Controller("admin/auth")
export class AuthController {
  constructor(@Inject(Store) private store: Store) {}
  @Post("login") async login(
    @Body() body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (req.headers.origin !== process.env.ADMIN_ORIGIN)
      throw new ForbiddenException("Origin required");
    const b = loginSchema.parse(body),
      user = await this.store.models.users
        .findOne({ email: b.email.toLowerCase() })
        .lean();
    const fallback =
      "$argon2id$v=19$m=65536,t=3,p=4$aW52YWxpZC1mYWxsYmFjaw$W5MHD3RvA2BH57m7Wqwd3E3bCF0BbqU1iMPFgdgWrrY";
    let valid = false;
    try {
      valid = await argon2.verify(user?.passwordHash || fallback, b.password);
    } catch {
      /* Same failure response. */
    }
    if (!user || !valid) {
      await this.store.audit("anonymous", "login-failed");
      throw new UnauthorizedException("Invalid credentials");
    }
    const raw = token(),
      csrf = token();
    await this.store.models.sessions.create({
      tokenHash: hashToken(raw),
      csrf,
      userId: user._id,
      expiresAt: new Date(Date.now() + 8 * 3600000),
    });
    res.cookie(cookieName(), raw, cookieOptions());
    await this.store.audit(String(user._id), "login");
    return { email: user.email, role: "owner", csrf };
  }
  @Get("me") @UseGuards(OwnerGuard) me(@Req() req: any) {
    return {
      email: req.owner.email,
      role: req.owner.role,
      csrf: req.session.csrf,
    };
  }
  @Post("logout") @UseGuards(OwnerGuard) async logout(
    @Req() req: any,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.store.models.sessions.deleteOne({ _id: req.session._id });
    res.clearCookie(cookieName(), cookieOptions());
    await this.store.audit(String(req.owner._id), "logout");
    return { ok: true };
  }
  @Get("sessions") @UseGuards(OwnerGuard) async sessions(@Req() req: any) {
    return {
      items: await this.store.models.sessions
        .find({ userId: req.owner._id, expiresAt: { $gt: new Date() } })
        .select("_id createdAt expiresAt")
        .lean(),
      currentId: String(req.session._id),
    };
  }
  @Delete("sessions/:id") @UseGuards(OwnerGuard) async revoke(
    @Param("id") id: string,
    @Req() req: any,
  ) {
    z.string()
      .regex(/^[a-f0-9]{24}$/)
      .parse(id);
    await this.store.models.sessions.deleteOne({
      _id: id,
      userId: req.owner._id,
    });
    await this.store.audit(String(req.owner._id), "revoke-session", id);
    return { ok: true };
  }
  @Post("change-password") @UseGuards(OwnerGuard) async password(
    @Body() body: unknown,
    @Req() req: any,
    @Res({ passthrough: true }) res: Response,
  ) {
    const b = passwordSchema.parse(body);
    if (!(await argon2.verify(req.owner.passwordHash, b.currentPassword)))
      throw new UnauthorizedException("Current password incorrect");
    await this.store.models.users.updateOne(
      { _id: req.owner._id },
      {
        $set: {
          passwordHash: await argon2.hash(b.newPassword, {
            type: argon2.argon2id,
          }),
        },
      },
    );
    await this.store.models.sessions.deleteMany({ userId: req.owner._id });
    res.clearCookie(cookieName(), cookieOptions());
    await this.store.audit(String(req.owner._id), "change-password");
    return { ok: true };
  }
}

const listQuery = z
  .object({
    page: z.coerce.number().int().min(1).max(100000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().max(100).optional(),
    status: z.string().max(30).optional(),
    sort: z
      .enum(["createdAt", "-createdAt", "sortOrder", "-sortOrder"])
      .default("-createdAt"),
  })
  .strict();
@Controller("admin")
@UseGuards(OwnerGuard)
export class AdminController {
  constructor(
    @Inject(Store) private store: Store,
    @Inject(Cms) private cms: Cms,
    @Inject(Media) private media: Media,
  ) {}
  @Get("overview") async overview() {
    const m = this.store.models;
    const [
      publishedProjects,
      draftProjects,
      activeServices,
      newMessages,
      totalMessages,
      mediaFiles,
      skills,
      last,
    ] = await Promise.all([
      m.projects.countDocuments({ status: "published" }),
      m.projects.countDocuments({ status: "draft" }),
      m.services.countDocuments({
        status: "published",
        "published.isVisible": true,
      }),
      m.messages.countDocuments({ status: "new" }),
      m.messages.countDocuments(),
      m.media.countDocuments({ status: "ready" }),
      m["skill-groups"].findOne({ key: "primary" }).lean(),
      m.audit
        .findOne({ action: { $in: ["publish", "save-draft"] } })
        .sort({ createdAt: -1 })
        .lean(),
    ]);
    return {
      publishedProjects,
      draftProjects,
      visibleSkills:
        skills?.published?.groups
          .filter((g: any) => g.isVisible)
          .reduce(
            (n: number, g: any) =>
              n + g.items.filter((s: any) => s.isVisible).length,
            0,
          ) || 0,
      activeServices,
      newMessages,
      totalMessages,
      mediaFiles,
      lastContentUpdate: last?.createdAt || skills?.updatedAt || null,
    };
  }
  @Post("media")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: 10485760, files: 1, fields: 4 },
    }),
  )
  upload(
    @UploadedFile() file: Express.Multer.File,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.media.upload(file, body, String(req.owner._id));
  }
  @Delete("media/:id") removeMedia(@Param("id") id: string, @Req() req: any) {
    return this.media.remove(id, String(req.owner._id));
  }
  @Get(":kind") async list(@Param("kind") kind: string, @Query() query: any) {
    if (singleton.includes(kind))
      return this.cms.model(kind).findOne({ key: "primary" }).lean();
    const aliases: Record<string, string> = {
        "audit-logs": "audit",
        messages: "messages",
        media: "media",
        projects: "projects",
        certificates: "certificates",
        experiences: "experiences",
        services: "services",
      },
      model = this.store.models[aliases[kind]];
    if (!model) throw new NotFoundException();
    const q = listQuery.parse(query),
      filter: any = {};
    if (q.status) filter.status = q.status;
    if (q.search) {
      const re = q.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const fields =
        kind === "messages"
          ? ["name", "email", "message"]
          : kind === "media"
            ? ["originalName"]
            : kind === "audit-logs"
              ? ["action", "target"]
              : [
                  "key",
                  "data.name.ar",
                  "data.name.en",
                  "data.title.ar",
                  "data.title.en",
                ];
      filter.$or = fields.map((f) => ({ [f]: { $regex: re, $options: "i" } }));
    }
    const sortField = q.sort.includes("sortOrder")
      ? "data.sortOrder"
      : "createdAt";
    const [items, total] = await Promise.all([
      model
        .find(filter)
        .sort({ [sortField]: q.sort.startsWith("-") ? -1 : 1, _id: 1 })
        .skip((q.page - 1) * q.limit)
        .limit(q.limit)
        .lean(),
      model.countDocuments(filter),
    ]);
    return {
      items:
        kind === "media"
          ? items.map((m: any) => ({
              ...m,
              storageProvider: m.storageProvider || "r2",
              publicUrl: mediaPublicUrl(m),
            }))
          : items,
      total,
      page: q.page,
      limit: q.limit,
      ...(kind === "media" ? { storageProvider: storageProvider() } : {}),
    };
  }
  @Get(":kind/:id") async detail(
    @Param("kind") kind: string,
    @Param("id") id: string,
  ) {
    if (kind === "messages") {
      z.string()
        .regex(/^[a-f0-9]{24}$/)
        .parse(id);
      const doc = await this.store.models.messages.findById(id).lean();
      if (!doc) throw new NotFoundException();
      return doc;
    }
    if (!["projects", "services", "certificates", "experiences"].includes(kind)) throw new NotFoundException();
    const doc = await this.cms.model(kind).findOne({ key: id }).lean();
    if (!doc) throw new NotFoundException();
    return doc;
  }
  @Put(":kind") save(
    @Param("kind") kind: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    if (!singleton.includes(kind)) throw new NotFoundException();
    return this.cms.save(kind, "primary", body, String(req.owner._id));
  }
  @Post(":kind") create(
    @Param("kind") kind: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.cms.create(kind, body, String(req.owner._id));
  }
  @Patch(":kind/:id") async patch(
    @Param("kind") kind: string,
    @Param("id") id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    if (kind === "messages") {
      z.string()
        .regex(/^[a-f0-9]{24}$/)
        .parse(id);
      const b = z
        .object({
          status: z.enum(["new", "read", "replied", "archived", "spam"]),
          adminNote: z.string().max(3000),
        })
        .strict()
        .parse(body);
      const doc = await this.store.models.messages
        .findByIdAndUpdate(
          id,
          {
            $set: {
              ...b,
              repliedAt: b.status === "replied" ? new Date() : undefined,
            },
          },
          { new: true, runValidators: true },
        )
        .lean();
      if (!doc) throw new NotFoundException();
      await this.store.audit(String(req.owner._id), "update-message", id);
      return doc;
    }
    return this.cms.save(kind, id, body, String(req.owner._id));
  }
  @Delete(":kind/:id") async remove(
    @Param("kind") kind: string,
    @Param("id") id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    if (kind === "messages") {
      z.string()
        .regex(/^[a-f0-9]{24}$/)
        .parse(id);
      await this.store.models.messages.deleteOne({ _id: id });
      await this.store.audit(String(req.owner._id), "delete-message", id);
      return { ok: true };
    }
    return this.cms.transition(
      kind,
      id,
      "archive",
      body,
      String(req.owner._id),
    );
  }
  @Post(":kind/:id/:action") transition(
    @Param("kind") kind: string,
    @Param("id") id: string,
    @Param("action") action: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    if (!["publish", "unpublish"].includes(action))
      throw new NotFoundException();
    return this.cms.transition(kind, id, action, body, String(req.owner._id));
  }
}
