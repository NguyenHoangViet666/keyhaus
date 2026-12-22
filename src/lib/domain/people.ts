/** How a customer is named in public (reviews, questions). Pure. */

/**
 * Given name plus the initial of the family name: "Nguyễn Thu Trang" ->
 * "Trang N.". The full name stays private.
 */
export function publicName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  const given = parts[parts.length - 1];
  if (!given) return "Khách hàng";
  const family = parts.length > 1 ? parts[0] : undefined;
  return family ? `${given} ${Array.from(family)[0]?.toUpperCase()}.` : given;
}
