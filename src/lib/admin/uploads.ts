import "server-only";

import { audit, type AdminActor } from "@/lib/audit";
import { withTransaction } from "@/lib/db/tx";
import { diffFields } from "@/lib/domain/audit";
import {
  assertUploadSize,
  storeImage,
  type StoredImage,
} from "@/lib/uploads/images";
import { uploadNameOf } from "@/lib/uploads/names";

/** Keeps the image and notes who brought it in. */
export async function recordUpload(
  actor: AdminActor,
  file: File,
  now: Date,
): Promise<StoredImage> {
  // Before the bytes are copied once more.
  assertUploadSize(file.size);
  const image = await storeImage(Buffer.from(await file.arrayBuffer()));
  await withTransaction((tx) =>
    audit(
      tx,
      actor,
      {
        action: "upload.create",
        entityType: "upload",
        entityId: uploadNameOf(image.url) ?? image.url,
        changes: diffFields(null, {
          url: image.url,
          width: image.width,
          height: image.height,
        }),
      },
      now,
    ),
  );
  return image;
}
