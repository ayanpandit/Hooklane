# Media Infrastructure Service

- **Source Files:**
  - `packages/src/infrastructure/storage.ts`
  - `packages/src/services/messaging/messaging.service.ts` (`uploadMediaAsset`, `getMediaAsset`)
- **Database Model:** `MediaAsset` (`media_assets`)

---

## 1. Architecture & Isolation

Instead of storing large binary blobs inside PostgreSQL rows, Hooklane stores binary objects through an abstracted `MediaStorageBackend` interface (`LocalMediaObjectStorage`, engineered for drop-in AWS S3 / Cloudflare R2 replacement), keeping lightweight metadata (`mimeType`, `fileName`, `sizeBytes`, `sha256`, `storageKey`) in PostgreSQL.

Every stored file is namespaced under `{projectId}/{assetId}.{ext}` with path-traversal canonicalization checks (`resolveSafePath`).

---

## 2. Security Validations (`validateMediaBuffer`)

- **Strict MIME Whitelist:** Permits only WhatsApp-compatible types (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`, `text/plain`, `text/csv`, `.docx`, `.xlsx`, `.zip`, `audio/ogg`, `audio/mpeg`, `audio/mp4`, `audio/aac`, `audio/amr`, `video/mp4`, `video/3gpp`).
- **Magic-Byte Signature Inspection:** Verifies PNG (`89 50 4E 47`), JPEG (`FF D8`), and PDF (`%PDF`) binary headers match the claimed Content-Type to prevent MIME spoofing.
- **Size Caps:** Enforces category-specific caps (`5 MB` images, `500 KB` WebP, up to `16 MB` docs/audio/video / `MAX_MEDIA_SIZE_BYTES`).
- **Lifecycle Cleanup:** Deleting a project invokes `mediaStorage.deleteProjectObjects(projectId)` alongside PostgreSQL cascade deletion.
