import path from "node:path";
import { ServiceUnavailableException } from "@nestjs/common";
export const storageProvider = (): "local" | "r2" =>
  process.env.MEDIA_STORAGE_PROVIDER === "local" ? "local" : "r2";
export const mediaKeyPattern =
  /^(portrait|project_cover|project_gallery|certificate|cv|og_image|other)\/[a-f0-9-]{36}\.(webp|pdf)$/;
export function localMediaPath(key: string) {
  if (!mediaKeyPattern.test(key)) throw new Error("Invalid media key");
  const root = path.resolve(
    __dirname,
    "..",
    process.env.LOCAL_UPLOAD_DIR || "uploads",
  );
  const file = path.resolve(root, key);
  if (!file.startsWith(root + path.sep)) throw new Error("Invalid media path");
  return file;
}
export function mediaPublicUrl(asset: any): string | undefined {
  if (!asset || asset.status !== "ready") return undefined;
  if (asset.storageProvider === "local") {
    if (!mediaKeyPattern.test(asset.key)) return undefined;
    const base =
      process.env.LOCAL_MEDIA_BASE_URL ||
      `http://localhost:${process.env.PORT || 3000}/${process.env.API_BASE_PATH || "api/v1"}/public/media`;
    const url = new URL(base);
    if (
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !(
        url.protocol === "https:" ||
        (process.env.NODE_ENV !== "production" &&
          url.protocol === "http:" &&
          ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
      )
    )
      throw new ServiceUnavailableException("Invalid CDN configuration");
    return `${base.replace(/\/$/, "")}/${asset.key}`;
  }
  if (!process.env.R2_PUBLIC_BASE_URL) return undefined;
  const url = new URL(process.env.R2_PUBLIC_BASE_URL);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new ServiceUnavailableException("Invalid CDN configuration");
  return `${process.env.R2_PUBLIC_BASE_URL.replace(/\/$/, "")}/${asset.key}`;
}
