// lib/storage.ts — private file storage on Cloudflare R2 (S3-compatible). Server-only.
//
// Files are never public. The browser uploads straight to R2 with a short-lived
// signed PUT URL (so large files don't pass through our server), and reads with
// a short-lived signed GET URL issued only after an access check.
//
// Env: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET.
// R2_ENDPOINT / R2_REGION override the endpoint and region (other S3-compatible servers, e.g. in testing).

import { randomBytes } from "crypto";
import {
  S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand, DeleteObjectsCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

let client: S3Client | null = null;

export function storageConfigured(): boolean {
  return Boolean(process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET
    && (process.env.R2_ACCOUNT_ID || process.env.R2_ENDPOINT));
}

function s3(): S3Client {
  if (!storageConfigured()) throw new Error("File storage is not configured (R2_* environment variables)");
  client ??= new S3Client({
    region: process.env.R2_REGION ?? "auto", // R2 uses "auto"; R2_REGION is for other S3-compatible servers
    endpoint: process.env.R2_ENDPOINT ?? `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    forcePathStyle: Boolean(process.env.R2_ENDPOINT),
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
    // Newer SDKs add checksum headers to signed URLs by default; browsers
    // uploading to R2 can't reproduce them, so only send checksums when required.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  return client;
}

const bucket = () => process.env.R2_BUCKET!;

/** A fresh, unguessable object key under a prefix, e.g. notes/<classroomId>/<random>.pdf */
export function newObjectKey(prefix: string, extension: string): string {
  return `${prefix}/${randomBytes(16).toString("hex")}.${extension}`;
}

/** Signed URL the browser PUTs the file to. Type and exact size are part of the signature. */
export async function signedUploadUrl(key: string, contentType: string, size: number, expiresIn = 600): Promise<string> {
  return getSignedUrl(
    s3(),
    new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: contentType, ContentLength: size }),
    { expiresIn, signableHeaders: new Set(["content-type", "content-length"]) },
  );
}

/**
 * Signed URL to read a file, for a few minutes. `inline` opens it in the browser instead of downloading.
 * `contentType` overrides the stored type (used to serve anything risky as a plain download).
 */
export async function signedDownloadUrl(key: string, fileName: string, inline = true, expiresIn = 300, contentType?: string): Promise<string> {
  const safeName = fileName.replace(/["\\\r\n]/g, "_");
  return getSignedUrl(
    s3(),
    new GetObjectCommand({
      Bucket: bucket(),
      Key: key,
      ResponseContentDisposition: `${inline ? "inline" : "attachment"}; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      ...(contentType ? { ResponseContentType: contentType } : {}),
    }),
    { expiresIn },
  );
}

/** Size and type of an uploaded object, or null if it isn't there. */
export async function headObject(key: string): Promise<{ size: number; contentType: string } | null> {
  try {
    const res = await s3().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    return { size: res.ContentLength ?? 0, contentType: res.ContentType ?? "" };
  } catch {
    return null;
  }
}

/** First bytes of an object — used to check a "PDF" really is one. */
export async function readObjectStart(key: string, bytes = 8): Promise<Buffer | null> {
  try {
    const res = await s3().send(new GetObjectCommand({ Bucket: bucket(), Key: key, Range: `bytes=0-${bytes - 1}` }));
    const chunks: Uint8Array[] = [];
    for await (const chunk of res.Body as AsyncIterable<Uint8Array>) chunks.push(chunk);
    return Buffer.concat(chunks);
  } catch {
    return null;
  }
}

export async function deleteObject(key: string): Promise<void> {
  await s3().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key })).catch(() => { /* best-effort */ });
}

export async function deleteObjects(keys: string[]): Promise<void> {
  for (let i = 0; i < keys.length; i += 1000) {
    const batch = keys.slice(i, i + 1000);
    if (batch.length === 0) continue;
    await s3().send(new DeleteObjectsCommand({
      Bucket: bucket(),
      Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true },
    })).catch(() => { /* best-effort */ });
  }
}

/** Whole object as UTF-8 text, refusing anything over `maxBytes`. Null if missing or too big. */
export async function readObjectText(key: string, maxBytes: number): Promise<string | null> {
  try {
    const res = await s3().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
    if ((res.ContentLength ?? 0) > maxBytes) return null;
    return await (res.Body as { transformToString: (enc?: string) => Promise<string> }).transformToString("utf-8");
  } catch {
    return null;
  }
}

/** Delete every object under a prefix (e.g. a whole classroom's uploads). Best-effort. */
export async function deletePrefix(prefix: string): Promise<void> {
  if (!prefix.endsWith("/") || prefix.length < 3) throw new Error("deletePrefix needs a folder-like prefix ending in /");
  let token: string | undefined;
  do {
    const page = await s3().send(new ListObjectsV2Command({ Bucket: bucket(), Prefix: prefix, ContinuationToken: token })).catch(() => null);
    if (!page) return;
    const keys = (page.Contents ?? []).map((o) => o.Key!).filter(Boolean);
    if (keys.length > 0) await deleteObjects(keys);
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
}
