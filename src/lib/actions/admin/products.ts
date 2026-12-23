"use server";

import { updateTag } from "next/cache";

import type { ActionResult, FormState } from "@/lib/actions/types";
import { adminAction, formObject } from "@/lib/admin/action";
import {
  deleteProduct,
  saveProduct,
  setProductStatus,
  type ImageWrite,
} from "@/lib/admin/products";
import {
  previewImport,
  runImport,
  type ImportPreview,
} from "@/lib/admin/product-import";
import { fieldRefusal } from "@/lib/admin/refusal";
import { ADMIN_ONLY } from "@/lib/auth/types";
import {
  getAdminProduct,
  type AdminProductDTO,
} from "@/lib/data/admin/products";
import { CATALOG_TAG, productTag } from "@/lib/data/cache-tags";
import { PRODUCT_STATUS_LABELS } from "@/lib/domain/product-rules";
import { publishFromAction } from "@/lib/orders/publish";
import { findUpload } from "@/lib/uploads/images";
import {
  importFileSchema,
  productSchema,
  productStatusSchema,
  variantIdentity,
  type ProductInput,
} from "@/lib/validation/admin/products";
import { recordIdSchema } from "@/lib/validation/admin/common";

const PATH = "/admin/products";

/** JSON of the product form; anything else fails the schema. */
function readPayload(formData: FormData): unknown {
  const payload = formData.get("payload");
  try {
    return typeof payload === "string" ? JSON.parse(payload) : null;
  } catch {
    return null;
  }
}

/**
 * New images have to be files the upload action stored. Their size comes from
 * the file, whatever the browser says.
 */
async function resolveImages(
  images: ProductInput["images"],
): Promise<ImageWrite[]> {
  return Promise.all(
    images.map(async (image, index) => {
      if (image.id !== null) return { ...image, width: 0, height: 0 };
      const upload = await findUpload(image.url);
      if (!upload) {
        throw fieldRefusal(
          `images.${index}.url`,
          "Không tìm thấy ảnh này. Bỏ nó đi rồi tải lại.",
        );
      }
      return { id: null, alt: image.alt, ...upload };
    }),
  );
}

/** Creates or updates a product and returns it as it now is. */
export async function saveProductAction(
  _previous: FormState<AdminProductDTO>,
  formData: FormData,
): Promise<ActionResult<AdminProductDTO>> {
  return adminAction(
    {
      roles: ADMIN_ONLY,
      path: PATH,
      schema: productSchema,
      input: readPayload(formData),
    },
    async (input, actor) => {
      const { id, options, variants, images, removedVariantIds } = input;
      const saved = await saveProduct(
        actor,
        {
          id,
          fields: {
            slug: input.slug,
            name: input.name,
            brandId: input.brandId,
            categoryId: input.categoryId,
            shortDescription: input.shortDescription,
            description: input.description,
            specs: input.specs,
            status: input.status,
            seoTitle: input.seoTitle,
            seoDescription: input.seoDescription,
          },
          attributes: input.attributes,
          images: await resolveImages(images),
          variants: variants.map(({ values, stock, ...variant }) => ({
            ...variant,
            ...variantIdentity(options, values),
            // The stock of a variant on sale changes under an open form.
            stock: variant.id === null ? stock : undefined,
          })),
          removedVariantIds,
          sortVariants: true,
        },
        new Date(),
      );
      updateTag(CATALOG_TAG);
      publishFromAction({ productIds: [saved.id], mailIds: saved.mailIds });
      const data = await getAdminProduct(saved.id);
      if (!data) throw new Error(`product ${saved.id} is gone after saving`);
      return {
        data,
        message: saved.created
          ? "Đã tạo sản phẩm."
          : saved.changed
            ? "Đã lưu. Cửa hàng hiện thay đổi ngay."
            : "Không có gì thay đổi.",
      };
    },
  );
}

export async function setProductStatusAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: ADMIN_ONLY,
      path: PATH,
      schema: productStatusSchema,
      input: formObject(formData),
    },
    async (input, actor) => {
      const mailIds = await setProductStatus(actor, input, new Date());
      updateTag(CATALOG_TAG);
      publishFromAction({ productIds: [input.id], mailIds });
      return {
        data: undefined,
        message: `Đã chuyển sang ${PRODUCT_STATUS_LABELS[input.status]}.`,
      };
    },
  );
}

export async function deleteProductAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: ADMIN_ONLY,
      path: PATH,
      schema: recordIdSchema,
      input: formObject(formData),
    },
    async ({ id }, actor) => {
      await deleteProduct(actor, id, new Date());
      updateTag(CATALOG_TAG);
      updateTag(productTag(id));
      return { data: undefined, message: "Đã xóa sản phẩm." };
    },
  );
}

const IMPORT_PATH = "/admin/products/import";

/** Reads the file and says what it would do, row by row. */
export async function previewImportAction(
  _previous: FormState<ImportPreview>,
  formData: FormData,
): Promise<ActionResult<ImportPreview>> {
  return adminAction(
    {
      roles: ADMIN_ONLY,
      path: IMPORT_PATH,
      schema: importFileSchema,
      input: { file: formData.get("file") },
    },
    async ({ file }) => {
      const preview = await previewImport(await bytesOf(file), new Date());
      return {
        data: preview,
        message:
          preview.invalid > 0
            ? `${preview.invalid} dòng có lỗi.`
            : `${preview.rows.length} dòng hợp lệ.`,
      };
    },
  );
}

export type ImportResult =
  | { done: true; rows: number; products: number }
  /** The shop changed since the preview: nothing was written. */
  | { done: false; preview: ImportPreview };

/** Imports the file, checked again from the first row. */
export async function confirmImportAction(
  _previous: FormState<ImportResult>,
  formData: FormData,
): Promise<ActionResult<ImportResult>> {
  return adminAction(
    {
      roles: ADMIN_ONLY,
      path: IMPORT_PATH,
      schema: importFileSchema,
      input: { file: formData.get("file") },
    },
    async (
      { file },
      actor,
    ): Promise<{ data: ImportResult; message: string }> => {
      const outcome = await runImport(actor, await bytesOf(file), new Date());
      if (!outcome.ok) {
        return {
          data: { done: false, preview: outcome.preview },
          message: "File có dòng lỗi nên chưa ghi gì.",
        };
      }
      const { productIds, mailIds, rows } = outcome;
      // Everything that shows a product carries this tag as well.
      updateTag(CATALOG_TAG);
      publishFromAction({ productIds: [], mailIds });
      return {
        data: { done: true, rows, products: productIds.length },
        message: `Đã nhập ${rows} biến thể của ${productIds.length} sản phẩm.`,
      };
    },
  );
}

const bytesOf = async (file: File) => new Uint8Array(await file.arrayBuffer());
