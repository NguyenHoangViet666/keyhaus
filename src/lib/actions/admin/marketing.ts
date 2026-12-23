"use server";

import { updateTag } from "next/cache";

import type { ActionResult, FormState } from "@/lib/actions/types";
import { adminAction, formObject } from "@/lib/admin/action";
import {
  deleteFlashSale,
  removeFlashItem,
  saveFlashItem,
  saveFlashSale,
  switchFlashSale,
} from "@/lib/admin/flash-sales";
import {
  deleteBanner,
  deleteCoupon,
  saveBanner,
  saveCoupon,
} from "@/lib/admin/marketing";
import { ADMIN_ONLY } from "@/lib/auth/types";
import { CATALOG_TAG, HOME_TAG, productTag } from "@/lib/data/cache-tags";
import { recordIdSchema } from "@/lib/validation/admin/common";
import {
  bannerSchema,
  couponSchema,
  flashItemKeySchema,
  flashItemSchema,
  flashSaleSchema,
  flashSaleSwitchSchema,
} from "@/lib/validation/admin/marketing";

/** Coupons, banners and flash sales: admin only (PLAN 7.5). */

// Coupons are read from the database every time: no cache to refresh.

export async function saveCouponAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: ADMIN_ONLY,
      path: "/admin/coupons",
      schema: couponSchema,
      input: formObject(formData),
    },
    async (input, actor) => {
      const { created } = await saveCoupon(actor, input, new Date());
      return {
        data: undefined,
        message: created ? `Đã tạo mã ${input.code}.` : "Đã lưu coupon.",
      };
    },
  );
}

export async function deleteCouponAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: ADMIN_ONLY,
      path: "/admin/coupons",
      schema: recordIdSchema,
      input: formObject(formData),
    },
    async ({ id }, actor) => {
      await deleteCoupon(actor, id, new Date());
      return { data: undefined, message: "Đã xóa coupon." };
    },
  );
}

export async function saveBannerAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: ADMIN_ONLY,
      path: "/admin/banners",
      schema: bannerSchema,
      input: formObject(formData),
    },
    async (input, actor) => {
      const { created } = await saveBanner(actor, input, new Date());
      updateTag(HOME_TAG);
      return {
        data: undefined,
        message: created ? "Đã tạo banner." : "Đã lưu banner.",
      };
    },
  );
}

export async function deleteBannerAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: ADMIN_ONLY,
      path: "/admin/banners",
      schema: recordIdSchema,
      input: formObject(formData),
    },
    async ({ id }, actor) => {
      await deleteBanner(actor, id, new Date());
      updateTag(HOME_TAG);
      return { data: undefined, message: "Đã xóa banner." };
    },
  );
}

/** Product pages, lists, the home page and `/flash-sale` all show the price. */
function refreshPrices(productIds: ReadonlyArray<number>): void {
  updateTag(CATALOG_TAG);
  updateTag(HOME_TAG);
  for (const id of productIds) updateTag(productTag(id));
}

export async function saveFlashSaleAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: ADMIN_ONLY,
      path: "/admin/flash-sales",
      schema: flashSaleSchema,
      input: formObject(formData),
    },
    async (input, actor) => {
      const saved = await saveFlashSale(actor, input, new Date());
      refreshPrices(saved.productIds);
      return {
        data: undefined,
        message: saved.created
          ? "Đã tạo flash sale, đang tắt. Thêm sản phẩm rồi bật lên."
          : "Đã lưu flash sale.",
      };
    },
  );
}

export async function switchFlashSaleAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: ADMIN_ONLY,
      path: "/admin/flash-sales",
      schema: flashSaleSwitchSchema,
      input: formObject(formData),
    },
    async (input, actor) => {
      const sale = await switchFlashSale(actor, input, new Date());
      refreshPrices(sale.productIds);
      return {
        data: undefined,
        message: input.isActive
          ? `Đã bật ${sale.name}.`
          : `Đã tắt ${sale.name}. Giá về như thường.`,
      };
    },
  );
}

export async function deleteFlashSaleAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: ADMIN_ONLY,
      path: "/admin/flash-sales",
      schema: recordIdSchema,
      input: formObject(formData),
    },
    async ({ id }, actor) => {
      const { productIds } = await deleteFlashSale(actor, id, new Date());
      refreshPrices(productIds);
      return { data: undefined, message: "Đã xóa flash sale." };
    },
  );
}

export async function saveFlashItemAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: ADMIN_ONLY,
      path: "/admin/flash-sales",
      schema: flashItemSchema,
      input: formObject(formData),
    },
    async (input, actor) => {
      const saved = await saveFlashItem(actor, input, new Date());
      refreshPrices(saved.productIds);
      return {
        data: undefined,
        message: saved.created
          ? "Đã thêm vào flash sale."
          : "Đã lưu giá và số suất.",
      };
    },
  );
}

export async function removeFlashItemAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: ADMIN_ONLY,
      path: "/admin/flash-sales",
      schema: flashItemKeySchema,
      input: formObject(formData),
    },
    async (input, actor) => {
      const { productIds } = await removeFlashItem(actor, input, new Date());
      refreshPrices(productIds);
      return { data: undefined, message: "Đã bỏ khỏi flash sale." };
    },
  );
}
