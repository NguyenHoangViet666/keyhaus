"use server";

import { refresh } from "next/cache";

import {
  createAddress,
  deleteAddress,
  setDefaultAddress,
  updateAddress,
  type AddressChange,
} from "@/lib/addresses/service";
import { requireUser } from "@/lib/auth/dal";
import { readCheckoutChoice, setCheckoutChoice } from "@/lib/checkout/cookies";
import { MAX_ADDRESSES } from "@/lib/domain/addresses";
import { addressSchema } from "@/lib/validation/addresses";
import { fieldErrorsOf } from "@/lib/validation/common";
import { idSchema } from "@/lib/validation/shop";

import {
  fail,
  INVALID_INPUT,
  type ActionResult,
  type FormState,
} from "./types";

/**
 * Address book (PLAN 5.1, 6.8). Read per request, never cached: `refresh()`
 * brings the new list back, on the account page and at the checkout.
 */

const PAGE = "/account/addresses";

const REFUSED = {
  not_found: "Địa chỉ này không còn trong sổ. Tải lại trang để xem lại.",
  full: `Sổ địa chỉ đã đủ ${MAX_ADDRESSES}. Xoá bớt một địa chỉ để thêm.`,
} as const;

const FIELDS = [
  "recipientName",
  "phone",
  "provinceCode",
  "ward",
  "street",
  "isDefault",
] as const;

/** Creates an address, or changes the one named by the hidden `id` field. */
export async function saveAddressAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const input = Object.fromEntries(
    FIELDS.map((name) => [name, formData.get(name) ?? undefined]),
  );
  const values = Object.fromEntries(
    FIELDS.map((name) => {
      const value = formData.get(name);
      return [name, typeof value === "string" ? value.slice(0, 255) : ""];
    }),
  );
  const parsed = addressSchema.safeParse(input);
  if (!parsed.success) {
    return fail(INVALID_INPUT, {
      fieldErrors: fieldErrorsOf(parsed.error),
      values,
    });
  }
  const rawId = formData.get("id");
  const id = rawId ? idSchema.safeParse(Number(rawId)) : null;
  if (id && !id.success) return fail(REFUSED.not_found, { values });

  const user = await requireUser(PAGE);
  const now = new Date();
  const change = id
    ? await updateAddress(user.id, id.data, parsed.data, now)
    : await createAddress(user.id, parsed.data, now);
  if (!change.ok) return fail(REFUSED[change.reason], { values });

  // An address added on the checkout page is the one to deliver to.
  if (formData.get("useAtCheckout") === "1") {
    const choice = await readCheckoutChoice();
    await setCheckoutChoice({ ...choice, addressId: change.id });
  }
  refresh();
  return {
    ok: true,
    data: undefined,
    message: id ? "Đã lưu địa chỉ." : "Đã thêm địa chỉ.",
  };
}

async function changeOne(
  input: { id: number },
  run: (userId: number, id: number, now: Date) => Promise<AddressChange>,
  message: string,
): Promise<ActionResult> {
  const id = idSchema.safeParse(input.id);
  if (!id.success) return fail(REFUSED.not_found);
  const user = await requireUser(PAGE);
  const change = await run(user.id, id.data, new Date());
  refresh();
  return change.ok
    ? { ok: true, data: undefined, message }
    : fail(REFUSED[change.reason]);
}

export async function setDefaultAddressAction(input: {
  id: number;
}): Promise<ActionResult> {
  return changeOne(input, setDefaultAddress, "Đã đổi địa chỉ mặc định.");
}

export async function deleteAddressAction(input: {
  id: number;
}): Promise<ActionResult> {
  return changeOne(input, deleteAddress, "Đã xoá địa chỉ.");
}
