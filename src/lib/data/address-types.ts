/** An address as the browser sees it. Plain JSON values, no server imports. */
export type AddressDTO = {
  id: number;
  recipientName: string;
  phone: string;
  provinceCode: string;
  provinceName: string;
  ward: string;
  street: string;
  isDefault: boolean;
};
