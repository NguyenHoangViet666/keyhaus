"use server";

import { updateTag } from "next/cache";

import type { ActionResult, FormState } from "@/lib/actions/types";
import { adminAction, formObject } from "@/lib/admin/action";
import {
  deleteBrand,
  deleteCategory,
  saveBrand,
  saveCategory,
} from "@/lib/admin/taxonomy";
import { ADMIN_ONLY } from "@/lib/auth/types";
import { CATALOG_TAG } from "@/lib/data/cache-tags";
import { brandSchema, categorySchema } from "@/lib/validation/admin/products";
import { recordIdSchema } from "@/lib/validation/admin/common";

export async function saveCategoryAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: ADMIN_ONLY,
      path: "/admin/categories",
      schema: categorySchema,
      input: formObject(formData),
    },
    async (input, actor) => {
      const { created } = await saveCategory(actor, input, new Date());
      updateTag(CATALOG_TAG);
      return {
        data: undefined,
        message: created ? "Đã tạo danh mục." : "Đã lưu danh mục.",
      };
    },
  );
}

export async function deleteCategoryAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: ADMIN_ONLY,
      path: "/admin/categories",
      schema: recordIdSchema,
      input: formObject(formData),
    },
    async ({ id }, actor) => {
      await deleteCategory(actor, id, new Date());
      updateTag(CATALOG_TAG);
      return { data: undefined, message: "Đã xóa danh mục." };
    },
  );
}

export async function saveBrandAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: ADMIN_ONLY,
      path: "/admin/brands",
      schema: brandSchema,
      input: formObject(formData),
    },
    async (input, actor) => {
      const { created } = await saveBrand(actor, input, new Date());
      updateTag(CATALOG_TAG);
      return {
        data: undefined,
        message: created ? "Đã tạo thương hiệu." : "Đã lưu thương hiệu.",
      };
    },
  );
}

export async function deleteBrandAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: ADMIN_ONLY,
      path: "/admin/brands",
      schema: recordIdSchema,
      input: formObject(formData),
    },
    async ({ id }, actor) => {
      await deleteBrand(actor, id, new Date());
      updateTag(CATALOG_TAG);
      return { data: undefined, message: "Đã xóa thương hiệu." };
    },
  );
}
