import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../config/env.js";
import { AppError } from "../utils/errors.js";

export const SUPPORTED_MEDIA_MIMES: Record<string, { category: "image" | "document" | "audio" | "video"; maxBytes: number; ext: string }> = {
  "image/jpeg": { category: "image", maxBytes: 5 * 1024 * 1024, ext: "jpg" },
  "image/png": { category: "image", maxBytes: 5 * 1024 * 1024, ext: "png" },
  "image/webp": { category: "image", maxBytes: 500 * 1024, ext: "webp" },
  "application/pdf": { category: "document", maxBytes: 16 * 1024 * 1024, ext: "pdf" },
  "text/plain": { category: "document", maxBytes: 16 * 1024 * 1024, ext: "txt" },
  "text/csv": { category: "document", maxBytes: 16 * 1024 * 1024, ext: "csv" },
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": { category: "document", maxBytes: 16 * 1024 * 1024, ext: "docx" },
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": { category: "document", maxBytes: 16 * 1024 * 1024, ext: "xlsx" },
  "application/zip": { category: "document", maxBytes: 16 * 1024 * 1024, ext: "zip" },
  "audio/ogg": { category: "audio", maxBytes: 16 * 1024 * 1024, ext: "ogg" },
  "audio/mpeg": { category: "audio", maxBytes: 16 * 1024 * 1024, ext: "mp3" },
  "audio/mp4": { category: "audio", maxBytes: 16 * 1024 * 1024, ext: "m4a" },
  "audio/aac": { category: "audio", maxBytes: 16 * 1024 * 1024, ext: "aac" },
  "audio/amr": { category: "audio", maxBytes: 16 * 1024 * 1024, ext: "amr" },
  "video/mp4": { category: "video", maxBytes: 16 * 1024 * 1024, ext: "mp4" },
  "video/3gpp": { category: "video", maxBytes: 16 * 1024 * 1024, ext: "3gp" },
};

export function normalizeMimeType(mimeType: string): string {
  return mimeType.split(";")[0].trim().toLowerCase();
}

export function validateMediaBuffer(buffer: Buffer, rawMimeType: string): {
  mimeType: string;
  category: "image" | "document" | "audio" | "video";
  sha256: string;
} {
  const mimeType = normalizeMimeType(rawMimeType);
  const spec = SUPPORTED_MEDIA_MIMES[mimeType];

  if (!spec) {
    throw new AppError(
      `Unsupported media MIME type '${mimeType}'.`,
      400,
      "UNSUPPORTED_MEDIA_TYPE",
      { mimeType, supported: Object.keys(SUPPORTED_MEDIA_MIMES) }
    );
  }

  if (buffer.length === 0) {
    throw new AppError("Media payload cannot be empty.", 400, "EMPTY_MEDIA");
  }

  const limit = Math.min(spec.maxBytes, config.maxMediaSizeBytes);
  if (buffer.length > limit) {
    throw new AppError(
      `Media size ${buffer.length} bytes exceeds limit of ${limit} bytes for ${mimeType}.`,
      413,
      "MEDIA_TOO_LARGE",
      { sizeBytes: buffer.length, limitBytes: limit }
    );
  }

  // Lightweight magic-byte signature verification for common binary formats
  if (mimeType === "image/png" && buffer.subarray(0, 4).toString("hex") !== "89504e47") {
    throw new AppError("File header does not match image/png signature.", 400, "INVALID_MEDIA_SIGNATURE");
  }
  if (mimeType === "image/jpeg" && !(buffer[0] === 0xff && buffer[1] === 0xd8)) {
    throw new AppError("File header does not match image/jpeg signature.", 400, "INVALID_MEDIA_SIGNATURE");
  }
  if (mimeType === "application/pdf" && buffer.subarray(0, 4).toString("ascii") !== "%PDF") {
    throw new AppError("File header does not match application/pdf signature.", 400, "INVALID_MEDIA_SIGNATURE");
  }

  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
  return { mimeType, category: spec.category, sha256 };
}

export interface MediaStorageBackend {
  putObject(projectId: string, assetId: string, ext: string, data: Buffer): Promise<string>;
  getObject(storageKey: string): Promise<Buffer>;
  deleteObject(storageKey: string): Promise<void>;
  deleteProjectObjects(projectId: string): Promise<void>;
}

/**
 * Local filesystem object storage partitioned cleanly by projectId.
 * Designed behind MediaStorageBackend so AWS S3 / R2 can be swapped cleanly in production.
 */
class LocalMediaObjectStorage implements MediaStorageBackend {
  private readonly baseDir: string;

  constructor(baseDir: string) {
    this.baseDir = path.resolve(baseDir);
  }

  private resolveSafePath(storageKey: string): string {
    const resolved = path.resolve(this.baseDir, storageKey);
    if (!resolved.startsWith(this.baseDir + path.sep) && resolved !== this.baseDir) {
      throw new AppError("Invalid storage path traversal detected.", 403, "INVALID_STORAGE_KEY");
    }
    return resolved;
  }

  async putObject(projectId: string, assetId: string, ext: string, data: Buffer): Promise<string> {
    const safeProject = projectId.replace(/[^a-zA-Z0-9_-]/g, "");
    const safeExt = ext.replace(/[^a-zA-Z0-9]/g, "") || "bin";
    const storageKey = `${safeProject}/${assetId}.${safeExt}`;
    const fullPath = this.resolveSafePath(storageKey);

    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, data);
    return storageKey;
  }

  async getObject(storageKey: string): Promise<Buffer> {
    const fullPath = this.resolveSafePath(storageKey);
    try {
      return await fs.readFile(fullPath);
    } catch {
      throw new AppError("Media object not found in storage.", 404, "MEDIA_NOT_FOUND");
    }
  }

  async deleteObject(storageKey: string): Promise<void> {
    const fullPath = this.resolveSafePath(storageKey);
    await fs.rm(fullPath, { force: true }).catch(() => {});
  }

  async deleteProjectObjects(projectId: string): Promise<void> {
    const safeProject = projectId.replace(/[^a-zA-Z0-9_-]/g, "");
    if (!safeProject) return;
    const projectDir = this.resolveSafePath(safeProject);
    await fs.rm(projectDir, { recursive: true, force: true }).catch(() => {});
  }
}

export const mediaStorage: MediaStorageBackend = new LocalMediaObjectStorage(config.mediaStorageDir);
