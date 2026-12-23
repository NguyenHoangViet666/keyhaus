"use client";

import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import type { AddressDTO } from "@/lib/data/address-types";

import { AddressForm, type AddressFormContext } from "./address-form";

/** `editing`: an address, "new", or null while the dialog is closed. */
export function AddressDialog({
  editing,
  onClose,
  context,
  first,
  atCheckout,
}: {
  editing: AddressDTO | "new" | null;
  onClose: () => void;
  context: AddressFormContext;
  first: boolean;
  atCheckout?: boolean;
}) {
  const { toast } = useToast();
  const address = editing === "new" ? null : editing;
  return (
    <Dialog
      open={editing !== null}
      onClose={onClose}
      title={address ? "Sửa địa chỉ" : "Thêm địa chỉ"}
      size="lg"
    >
      <AddressForm
        address={address}
        context={context}
        first={first}
        atCheckout={atCheckout}
        onCancel={onClose}
        onSaved={(message) => {
          onClose();
          toast({ tone: "success", title: message });
        }}
      />
    </Dialog>
  );
}
