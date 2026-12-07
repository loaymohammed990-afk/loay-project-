import { Injectable, Inject } from "@nestjs/common";
import { InjectConnection } from "@nestjs/mongoose";
import { Connection, Schema } from "mongoose";
import { schemas } from "./validation";

@Injectable()
export class Store {
  private mutationQueue: Promise<void> = Promise.resolve();
  async exclusive<T>(operation: () => Promise<T>): Promise<T> {
    const previous = this.mutationQueue;
    let release!: () => void;
    this.mutationQueue = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      return await operation();
    } finally {
      release();
    }
  }
  readonly models: Record<string, any> = {};
  constructor(@InjectConnection() readonly connection: Connection) {
    for (const [kind, collection] of Object.entries({
      profile: "profiles",
      content: "page_contents",
      "skill-groups": "skill_groups",
      settings: "site_settings",
      projects: "projects",
      certificates: "certificates",
        experiences: "experiences",
      services: "services",
    })) {
      const schema = new Schema(
        {
          key: { type: String, required: true, unique: true },
          data: {
            type: Schema.Types.Mixed,
            required: true,
            validate: (d: unknown) => schemas[kind].safeParse(d).success,
          },
          published: Schema.Types.Mixed,
          status: {
            type: String,
            enum: ["draft", "published", "archived"],
            default: "draft",
          },
          revision: { type: Number, default: 0 },
          publishedAt: Date,
        },
        { timestamps: true, strict: "throw" },
      );
      schema.index({ status: 1, "data.sortOrder": 1 });
      this.models[kind] = connection.model(collection, schema, collection);
    }
    const definitions: Record<string, any> = {
      users: {
        email: { type: String, unique: true, required: true },
        passwordHash: { type: String, required: true },
        role: { type: String, enum: ["owner"], default: "owner", unique: true },
      },
      sessions: {
        tokenHash: { type: String, unique: true, required: true },
        userId: { type: Schema.Types.ObjectId, required: true },
        csrf: { type: String, required: true },
        expiresAt: { type: Date, required: true, index: { expires: 0 } },
      },
      messages: {
        name: { type: String, required: true, maxlength: 80 },
        email: { type: String, required: true, maxlength: 254 },
        message: { type: String, required: true, maxlength: 3000 },
        locale: String,
        status: {
          type: String,
          enum: ["new", "read", "replied", "archived", "spam"],
          default: "new",
        },
        adminNote: { type: String, default: "", maxlength: 3000 },
        source: { type: String, default: "website" },
        repliedAt: Date,
      },
      media: {
        storageProvider: { type: String, enum: ["local", "r2"], default: "r2" },
        key: { type: String, required: true, unique: true },
        kind: String,
        mimeType: String,
        sizeBytes: Number,
        width: Number,
        height: Number,
        alt: { ar: String, en: String },
        originalName: String,
        status: { type: String, enum: ["ready", "deleted"], default: "ready" },
      },
      audit: {
        actorId: String,
        action: { type: String, required: true },
        target: String,
      },
    };
    for (const [k, def] of Object.entries(definitions)) {
      const schema = new Schema(def, { timestamps: true, strict: "throw" });
      if (k === "messages" || k === "media")
        schema.index({ status: 1, createdAt: -1 });
      if (k === "audit") schema.index({ actorId: 1, createdAt: -1 });
      this.models[k] = connection.model(
        k,
        schema,
        (
          {
            users: "admin_users",
            sessions: "admin_sessions",
            messages: "contact_messages",
            media: "media_assets",
            audit: "audit_logs",
          } as any
        )[k],
      );
    }
  }
  async audit(actorId: string, action: string, target = "") {
    await this.models.audit.create({ actorId, action, target });
  }
  async indexes() {
    await Promise.all(Object.values(this.models).map((m) => m.init()));
  }
}
