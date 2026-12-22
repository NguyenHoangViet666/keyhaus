/** Address book rules (PLAN 5.1, 6.8). Pure. */

/** Addresses one customer can keep. */
export const MAX_ADDRESSES = 10;

/** "12 ngõ 5 Phố Nối, Phường Mỹ Hào, Hưng Yên": there is no district level. */
export function addressLine(address: {
  street: string;
  ward: string;
  provinceName: string;
}): string {
  return `${address.street}, ${address.ward}, ${address.provinceName}`;
}
