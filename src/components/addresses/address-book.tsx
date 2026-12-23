"use client";

import { useRef, useState, useTransition } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import {
  deleteAddressAction,
  setDefaultAddressAction,
} from "@/lib/actions/addresses";
import type { ActionResult } from "@/lib/actions/types";
import type { AddressDTO } from "@/lib/data/address-types";
import { addressLine, MAX_ADDRESSES } from "@/lib/domain/addresses";

import { AddressDialog } from "./address-dialog";
import type { AddressFormContext } from "./address-form";

/** `/account/addresses`: a ruled list, the default address first. */
export function AddressBook({
  addresses,
  context,
}: {
  addresses: AddressDTO[];
  context: AddressFormContext;
}) {
  const { toast } = useToast();
  const [editing, setEditing] = useState<AddressDTO | "new" | null>(null);
  const [deleting, setDeleting] = useState<AddressDTO | null>(null);
  const [pending, startTransition] = useTransition();
  const listRef = useRef<HTMLDivElement>(null);
  const full = addresses.length >= MAX_ADDRESSES;

  const run = (action: () => Promise<ActionResult>, onDone?: () => void) =>
    startTransition(async () => {
      const result = await action();
      toast(
        result.ok
          ? { tone: "success", title: result.message ?? "Đã lưu." }
          : { tone: "error", title: result.error },
      );
      onDone?.();
    });

  return (
    <div
      ref={listRef}
      tabIndex={-1}
      className="flex flex-col gap-5 focus:outline-none"
    >
      {addresses.length === 0 ? (
        <EmptyState
          title="Chưa có địa chỉ nào"
          description="Thêm một địa chỉ để chọn nhanh khi đặt hàng."
          action={
            <Button onClick={() => setEditing("new")}>Thêm địa chỉ</Button>
          }
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-mono text-sm text-ink-2 tabular">
              {addresses.length}/{MAX_ADDRESSES} địa chỉ
            </p>
            <Button disabled={full} onClick={() => setEditing("new")}>
              Thêm địa chỉ
            </Button>
          </div>
          <ul className="border-t border-ink">
            {addresses.map((address) => {
              const name = `${address.recipientName}, ${address.street}`;
              return (
                <li
                  key={address.id}
                  className="flex flex-col gap-3 border-b border-rule py-5 sm:flex-row sm:items-start sm:justify-between sm:gap-6"
                >
                  <div className="flex min-w-0 flex-col gap-1 text-sm leading-6">
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-semibold break-words">
                        {address.recipientName}
                      </span>
                      <span className="font-mono tabular">{address.phone}</span>
                      {address.isDefault ? (
                        <Badge tone="solid">Mặc định</Badge>
                      ) : null}
                    </p>
                    <p className="break-words text-ink-2">
                      {addressLine(address)}
                    </p>
                  </div>
                  <div className="-ml-3 flex shrink-0 flex-wrap sm:-mr-3 sm:ml-0">
                    {address.isDefault ? null : (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={pending}
                        aria-label={`Đặt làm mặc định: ${name}`}
                        onClick={() =>
                          run(() => setDefaultAddressAction({ id: address.id }))
                        }
                      >
                        Đặt làm mặc định
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={pending}
                      aria-label={`Sửa: ${name}`}
                      onClick={() => setEditing(address)}
                    >
                      Sửa
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={pending}
                      aria-label={`Xóa: ${name}`}
                      onClick={() => setDeleting(address)}
                    >
                      Xóa
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <AddressDialog
        editing={editing}
        onClose={() => setEditing(null)}
        context={context}
        first={addresses.length === 0}
      />
      <Dialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Xóa địa chỉ này?"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              Giữ lại
            </Button>
            <Button
              variant="danger"
              loading={pending}
              onClick={() => {
                if (!deleting) return;
                run(
                  () => deleteAddressAction({ id: deleting.id }),
                  () => {
                    setDeleting(null);
                    listRef.current?.focus({ preventScroll: true });
                  },
                );
              }}
            >
              Xóa địa chỉ
            </Button>
          </>
        }
      >
        {deleting ? (
          <p>
            {deleting.recipientName}, {addressLine(deleting)}. Đơn đã đặt không
            bị ảnh hưởng.
          </p>
        ) : null}
      </Dialog>
    </div>
  );
}
