import "server-only";

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { customAlphabet } from "nanoid";
import sharp, { type OutputInfo } from "sharp";

import { Refusal } from "@/lib/admin/refusal";
import { getEnv } from "@/lib/env";

import { isUploadName, uploadNameOf, uploadUrl } from "./names";

/** Uploaded images (PLAN 13): checked by content, re-encoded, renamed. */

export type StoredImage = { url: string; width: number; height: number };

/** Longest side that is kept: enough for the zoom of the product page. */
const MAX_SIDE = 2000;
/** A few kilobytes can unpack to gigabytes; phones make about 50 MP. */
const MAX_PIXELS = 60_000_000;

const randomName = customAlphabet("0123456789abcdefghijklmnopqrstuvwxyz", 24);

// Not inlined at build time: the folder may differ per server.
const uploadPath = (name: string): string =>
  path.join(/* turbopackIgnore: true */ getEnv().UPLOAD_DIR, name);

const startsWith = (bytes: Buffer, magic: ReadonlyArray<number>): boolean =>
  magic.every((byte, index) => bytes[index] === byte);

/** File type from the first bytes; the name and MIME type prove nothing. */
export function sniffImage(bytes: Buffer): "jpeg" | "png" | "webp" | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return "png";
  }
  if (
    bytes.subarray(0, 4).toString("latin1") === "RIFF" &&
    bytes.subarray(8, 12).toString("latin1") === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

const NOT_AN_IMAGE = "Chỉ nhận ảnh JPG, PNG hoặc WebP.";
const UNREADABLE = "Không đọc được ảnh này. Thử lưu lại ảnh rồi tải lên.";

export function assertUploadSize(bytes: number): void {
  const limit = getEnv().UPLOAD_MAX_MB;
  if (bytes > limit * 1024 * 1024) {
    throw new Refusal(
      `Ảnh nặng quá ${limit.toLocaleString("vi-VN")} MB. Giảm dung lượng rồi tải lại.`,
    );
  }
}

/**
 * Writes the image as a new WebP file. Encoding again drops EXIF data (often
 * the place it was taken) and anything hidden behind the picture.
 */
export async function storeImage(bytes: Buffer): Promise<StoredImage> {
  if (bytes.length === 0) throw new Refusal("Chọn một ảnh để tải lên.");
  assertUploadSize(bytes.length);
  const kind = sniffImage(bytes);
  if (!kind) throw new Refusal(NOT_AN_IMAGE);

  const options = { limitInputPixels: MAX_PIXELS };
  let result: { data: Buffer; info: OutputInfo };
  try {
    const { format } = await sharp(bytes, options).metadata();
    if (format !== kind) throw new Refusal(NOT_AN_IMAGE);
    result = await sharp(bytes, options)
      .rotate()
      .resize({
        width: MAX_SIDE,
        height: MAX_SIDE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 85 })
      .toBuffer({ resolveWithObject: true });
  } catch (error) {
    if (error instanceof Refusal) throw error;
    throw new Refusal(UNREADABLE);
  }

  const name = `${randomName()}.webp`;
  await mkdir(uploadPath(""), { recursive: true });
  await writeFile(uploadPath(name), result.data, { flag: "wx" });
  return {
    url: uploadUrl(name),
    width: result.info.width,
    height: result.info.height,
  };
}

const isMissing = (error: unknown): boolean =>
  (error as NodeJS.ErrnoException | null)?.code === "ENOENT";

/** Bytes of an uploaded image; null for any other name. */
export async function readUpload(name: string): Promise<Buffer | null> {
  if (!isUploadName(name)) return null;
  try {
    return await readFile(uploadPath(name));
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

/**
 * The image behind an address a form sent back, measured again from the file.
 * null when it is not one of our uploads.
 */
export async function findUpload(url: string): Promise<StoredImage | null> {
  const name = uploadNameOf(url);
  const bytes = name ? await readUpload(name) : null;
  if (!bytes) return null;
  const { width, height } = await sharp(bytes).metadata();
  return { url, width, height };
}
