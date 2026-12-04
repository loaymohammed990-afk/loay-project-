import "dotenv/config";
import { z } from "zod";
export function config() {
  const env = z
    .object({
      MONGODB_URI: z.string().min(1),
      MEDIA_STORAGE_PROVIDER: z.enum(["r2", "local"]).default("r2"),
      SESSION_SECRET: z.string().min(32),
      ADMIN_ORIGIN: z.string().url(),
      WEB_ORIGIN: z.string().url(),
      NODE_ENV: z
        .enum(["development", "test", "production"])
        .default("development"),
      PORT: z.coerce.number().int().min(1).max(65535).default(3000),
      API_BASE_PATH: z
        .string()
        .regex(/^[a-z0-9/]+$/)
        .default("api/v1"),
      MAX_IMAGE_BYTES: z.coerce
        .number()
        .int()
        .min(1024)
        .max(5242880)
        .default(5242880),
      MAX_PDF_BYTES: z.coerce
        .number()
        .int()
        .min(1024)
        .max(10485760)
        .default(10485760),
    })
    .passthrough()
    .parse(process.env);
  for (const origin of [env.ADMIN_ORIGIN, env.WEB_ORIGIN]) {
    const u = new URL(origin);
    if (u.origin !== origin) throw Error("Origins must not contain paths");
    if (env.NODE_ENV === "production" && u.protocol !== "https:")
      throw Error("Production requires HTTPS");
  }
  return env;
}
