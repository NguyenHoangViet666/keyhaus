"use client";

import { useActionState, useId, useRef, useState } from "react";

import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { saveAddressAction } from "@/lib/actions/addresses";
import type { FormState } from "@/lib/actions/types";
import type { AddressDTO } from "@/lib/data/address-types";
import { PROVINCES_FOR_SELECT } from "@/lib/geo/provinces";

import { useWardNames } from "./use-ward-names";

const PROVINCE_OPTIONS = PROVINCES_FOR_SELECT.map((province) => ({
  value: province.code,
  label: province.name,
}));

export type AddressFormContext = {
  /**
   * Filled into a new address: name of the account, and its phone or the one
   * already used in the address book.
   */
  owner: { fullName: string; phone: string | null };
  /** There is a ward list to suggest names from. */
  offersWards: boolean;
};

/** Province, ward, street: there is no district level (PLAN 6.8). */
export function AddressForm({
  address,
  context,
  first,
  atCheckout = false,
  onSaved,
  onCancel,
}: {
  /** null adds a new address. */
  address: AddressDTO | null;
  context: AddressFormContext;
  /** The address book is empty: this one becomes the default. */
  first: boolean;
  /** Deliver the current order to this address once it is saved. */
  atCheckout?: boolean;
  onSaved?: (message: string) => void;
  onCancel?: () => void;
}) {
  const [state, formAction] = useActionState<FormState, FormData>(
    async (previous, formData) => {
      const result = await saveAddressAction(previous, formData);
      if (result?.ok) onSaved?.(result.message ?? "");
      return result;
    },
    null,
  );
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, state);
  const failure = state && !state.ok ? state : null;
  const errors = failure?.fieldErrors;
  const values = failure?.values;

  const [province, setProvince] = useState(address?.provinceCode ?? "");
  const wards = useWardNames(province, context.offersWards);
  const wardListId = useId();
  const provinceValue = values?.provinceCode ?? address?.provinceCode ?? "";

  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      className="flex flex-col gap-5"
    >
      {address ? <input type="hidden" name="id" value={address.id} /> : null}
      {atCheckout ? (
        <input type="hidden" name="useAtCheckout" value="1" />
      ) : null}
      {failure ? (
        <Alert tone="danger" tabIndex={-1}>
          {failure.error}
        </Alert>
      ) : null}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Người nhận" error={errors?.recipientName} required>
          <Input
            name="recipientName"
            autoComplete="name"
            maxLength={120}
            defaultValue={
              values?.recipientName ??
              address?.recipientName ??
              context.owner.fullName
            }
          />
        </Field>
        <Field label="Số điện thoại" error={errors?.phone} required>
          <Input
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            maxLength={20}
            defaultValue={
              values?.phone ?? address?.phone ?? context.owner.phone ?? ""
            }
          />
        </Field>
        <Field label="Tỉnh, thành phố" error={errors?.provinceCode} required>
          <Select
            // React empties the form after an action; a <select> only takes
            // its new default value when it is mounted again.
            key={provinceValue}
            name="provinceCode"
            autoComplete="address-level1"
            placeholder="Chọn tỉnh, thành phố"
            options={PROVINCE_OPTIONS}
            defaultValue={provinceValue}
            onChange={(event) => setProvince(event.target.value)}
          />
        </Field>
        <Field label="Xã, phường, đặc khu" error={errors?.ward} required>
          <Input
            name="ward"
            autoComplete="address-level2"
            maxLength={120}
            list={wards.length > 0 ? wardListId : undefined}
            defaultValue={values?.ward ?? address?.ward ?? ""}
          />
        </Field>
        <Field
          label="Số nhà, tên đường"
          error={errors?.street}
          required
          className="sm:col-span-2"
        >
          <Input
            name="street"
            autoComplete="address-line1"
            maxLength={255}
            defaultValue={values?.street ?? address?.street ?? ""}
          />
        </Field>
      </div>
      {wards.length > 0 ? (
        <datalist id={wardListId}>
          {wards.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      ) : null}
      {first || address?.isDefault ? null : (
        <Checkbox
          name="isDefault"
          label="Đặt làm địa chỉ mặc định"
          defaultChecked={values?.isDefault === "on"}
        />
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {onCancel ? (
          <Button variant="ghost" onClick={onCancel}>
            Bỏ qua
          </Button>
        ) : null}
        <SubmitButton loadingLabel="Đang lưu địa chỉ">
          {address ? "Lưu địa chỉ" : "Thêm địa chỉ"}
        </SubmitButton>
      </div>
    </form>
  );
}
