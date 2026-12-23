"use server";

import { z } from "zod";

import type { ActionResult, FormState } from "@/lib/actions/types";
import { adminAction } from "@/lib/admin/action";
import { ADMIN_ONLY } from "@/lib/auth/types";
import { recordUpload } from "@/lib/admin/uploads";
import type { StoredImage } from "@/lib/uploads/images";

const uploadSchema = z.object({
  file: z.file({ error: "Chọn một ảnh để tải lên." }),
});

/** Stores one image for a product, a banner or a brand logo. */
export async function uploadImageAction(
  _previous: FormState<StoredImage>,
  formData: FormData,
): Promise<ActionResult<StoredImage>> {
  return adminAction(
    {
      roles: ADMIN_ONLY,
      path: "/admin/products",
      schema: uploadSchema,
      input: { file: formData.get("file") },
    },
    async ({ file }, actor) => ({
      data: await recordUpload(actor, file, new Date()),
      message: "Đã tải ảnh lên.",
    }),
  );
}
