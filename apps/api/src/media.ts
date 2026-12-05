import {
  Injectable,
  Inject,
  UnprocessableEntityException,
  UnsupportedMediaTypeException,
  PayloadTooLargeException,
  ServiceUnavailableException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import sharp from "sharp";
import { PDFDocument, PDFName } from "pdf-lib";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { Store } from "./store";
import { mkdir, writeFile, unlink, readFile } from "node:fs/promises";
import path from "node:path";
import {
  storageProvider,
  localMediaPath,
  mediaKeyPattern,
  mediaPublicUrl,
} from "./storage";

export async function validateFile(file: Express.Multer.File, kind: string) {
  const maxImage = Number(process.env.MAX_IMAGE_BYTES || 5242880),
    maxPdf = Number(process.env.MAX_PDF_BYTES || 10485760);
  if (kind === "cv" || (kind === "certificate" && (file.mimetype === "application/pdf" || /\.pdf$/i.test(file.originalname)))) {
    if (file.size > maxPdf) throw new PayloadTooLargeException();
    if (
      file.mimetype !== "application/pdf" ||
      !file.originalname.toLowerCase().endsWith(".pdf") ||
      file.buffer.subarray(0, 5).toString() !== "%PDF-"
    )
      throw new UnsupportedMediaTypeException("Valid PDF required");
    try {
      const pdf = await PDFDocument.load(file.buffer, {
        ignoreEncryption: false,
      });
      if (pdf.getPageCount() < 1 || pdf.getPageCount() > 100) throw Error();
      // Refuse active PDF object dictionaries, including compressed objects exposed by the parser.
      for (const [, obj] of pdf.context.enumerateIndirectObjects()) {
        const value = obj.toString();
        if (
          /\/(JavaScript|JS|Launch|OpenAction|AA|EmbeddedFiles|RichMedia|XFA)\b/.test(
            value,
          )
        )
          throw Error();
      }
      pdf.catalog.delete(PDFName.of("Metadata"));
      return {
        buffer: Buffer.from(await pdf.save()),
        mimeType: "application/pdf",
        extension: "pdf",
      };
    } catch {
      throw new UnsupportedMediaTypeException(
        "Invalid, encrypted or active PDF",
      );
    }
  }
  if (file.size > maxImage) throw new PayloadTooLargeException();
  const types: Record<string, string> = {
    "image/png": "png",
    "image/jpeg": "jpeg",
    "image/webp": "webp",
    "image/avif": "avif",
  };
  if (
    !types[file.mimetype] ||
    !/\.(png|jpe?g|webp|avif)$/i.test(file.originalname)
  )
    throw new UnsupportedMediaTypeException("Raster image required");
  try {
    const image = sharp(file.buffer, {
      limitInputPixels: 40000000,
      animated: false,
    });
    const info = await image.metadata();
    if (
      info.format !== types[file.mimetype] &&
      !(file.mimetype === "image/avif" && info.format === "heif")
    )
      throw Error();
    if (
      !info.width ||
      !info.height ||
      info.width > 12000 ||
      info.height > 12000
    )
      throw Error();
    const { data, info: out } = await image
      .rotate()
      .webp({ quality: 85 })
      .toBuffer({ resolveWithObject: true });
    return {
      buffer: data,
      mimeType: "image/webp",
      extension: "webp",
      width: out.width,
      height: out.height,
    };
  } catch {
    throw new UnsupportedMediaTypeException("Invalid image");
  }
}
@Injectable()
export class Media {
  constructor(@Inject(Store) readonly store: Store) {}
  client() {
    const {
      R2_ACCOUNT_ID,
      R2_ACCESS_KEY_ID,
      R2_SECRET_ACCESS_KEY,
      R2_BUCKET_NAME,
      R2_PUBLIC_BASE_URL,
    } = process.env;
    if (
      !R2_ACCOUNT_ID ||
      !R2_ACCESS_KEY_ID ||
      !R2_SECRET_ACCESS_KEY ||
      !R2_BUCKET_NAME ||
      !R2_PUBLIC_BASE_URL
    )
      throw new ServiceUnavailableException("R2 is not configured");
    const u = new URL(R2_PUBLIC_BASE_URL);
    if (
      u.protocol !== "https:" ||
      u.username ||
      u.password ||
      u.search ||
      u.hash
    )
      throw new ServiceUnavailableException("Invalid CDN configuration");
    return new S3Client({
      region: "auto",
      endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: R2_ACCESS_KEY_ID,
        secretAccessKey: R2_SECRET_ACCESS_KEY,
      },
    });
  }
  async upload(file: Express.Multer.File, body: any, actor: string) {
    if (!file) throw new UnprocessableEntityException("File required");
    const b = z
      .object({
        kind: z.enum([
          "portrait",
          "project_cover",
          "project_gallery",
          "certificate",
          "cv",
          "og_image",
          "other",
        ]),
        altAr: z.string().max(300),
        altEn: z.string().max(300),
      })
      .strict()
      .parse(body);
    if (b.kind !== "cv" && !(b.kind === "certificate" && file.mimetype === "application/pdf") && (!b.altAr.trim() || !b.altEn.trim()))
      throw new UnprocessableEntityException(
        "Arabic and English alt text required",
      );
    const asset = await validateFile(file, b.kind),
      provider = storageProvider(),
      key = `${b.kind}/${randomUUID()}.${asset.extension}`;
    const publicUrl=mediaPublicUrl({key,status:'ready',storageProvider:provider});
    const client = provider === "r2" ? this.client() : undefined;
    if (provider === "local") {
      const location = localMediaPath(key);
      await mkdir(path.dirname(location), { recursive: true });
      await writeFile(location, asset.buffer, { flag: "wx" });
    } else
      await client!.send(
        new PutObjectCommand({
          Bucket: process.env.R2_BUCKET_NAME,
          Key: key,
          Body: asset.buffer,
          ContentType: asset.mimeType,
          CacheControl: "public,max-age=31536000,immutable",
        }),
      );
    let record;
    try {
      record = await this.store.models.media.create({
        storageProvider: provider,
        key,
        kind: b.kind,
        mimeType: asset.mimeType,
        sizeBytes: asset.buffer.length,
        width: asset.width,
        height: asset.height,
        alt: { ar: b.altAr, en: b.altEn },
        originalName: file.originalname.replace(/[^\w. -]/g, "").slice(0, 150),
      });
    } catch (error) {
      if (provider === "local") await unlink(localMediaPath(key));
      else
        await client!.send(
          new DeleteObjectCommand({
            Bucket: process.env.R2_BUCKET_NAME,
            Key: key,
          }),
        );
      throw error;
    }
    await this.store.audit(actor, "upload", String(record._id));
    return { ...record.toObject(), publicUrl };
  }
  async localFile(kind: string, filename: string) {
    const key = `${kind}/${filename}`;
    if (!mediaKeyPattern.test(key)) throw new NotFoundException();
    const record = await this.store.models.media
      .findOne({ key, storageProvider: "local", status: "ready" })
      .lean();
    if (!record) throw new NotFoundException();
    try {
      return {
        buffer: await readFile(localMediaPath(key)),
        mimeType: record.mimeType,
      };
    } catch (error: any) {
      if (error.code === "ENOENT") throw new NotFoundException();
      throw error;
    }
  }
  async remove(id: string, actor: string) {
    return this.store.exclusive(() => this.removeLocked(id, actor));
  }
  private async removeLocked(id: string, actor: string) {
    if (!/^[a-f0-9]{24}$/.test(id)) throw new NotFoundException();
    const record = await this.store.models.media
      .findOne({ _id: id, status: "ready" })
      .lean();
    if (!record) throw new NotFoundException();
    for (const k of ["profile", "settings", "projects", "certificates"]) {
      const clauses = [];
      for (const root of ["data", "published"])
        for (const f of [
          "portraitMediaId",
          "cvMediaId",
          "certificateMediaId",
          "coverMediaId",
          "ogImageMediaId",
          "galleryMediaIds",
        ])
          clauses.push({ [`${root}.${f}`]: id });
      if (await this.store.models[k].exists({ $or: clauses }))
        throw new ConflictException(
          "Media is in use by a draft or published record",
        );
    }
    if (record.storageProvider === "local") {
      try {
        await unlink(localMediaPath(record.key));
      } catch (error: any) {
        if (error.code !== "ENOENT") throw error;
      }
    } else
      await this.client().send(
        new DeleteObjectCommand({
          Bucket: process.env.R2_BUCKET_NAME,
          Key: record.key,
        }),
      );
    await this.store.models.media.updateOne(
      { _id: id },
      { $set: { status: "deleted" } },
    );
    await this.store.audit(actor, "delete-media", id);
    return { ok: true };
  }
}
