/**
 * The 34 province-level units in effect since 2025-07-01 (PLAN 6.8):
 * 6 centrally-run cities + 28 provinces. There is no district level any more:
 * an address is province -> ward/commune -> street.
 *
 * `region` is the shop's own shipping convention (PLAN 6.6), not an
 * administrative division: north = Hà Tĩnh and everything above it;
 * central = Huế, Quảng Trị, Đà Nẵng, Quảng Ngãi, Gia Lai, Khánh Hòa,
 * Đắk Lắk, Lâm Đồng; south = the rest.
 *
 * Codes are the shop's own short codes (2-4 uppercase letters, `char(4)` in
 * the database, `WAREHOUSE_PROVINCE_CODE` in `.env`). They are stored in
 * addresses and order snapshots, so never rename an existing code.
 */

export const REGIONS = ["north", "central", "south"] as const;
export type Region = (typeof REGIONS)[number];

export const REGION_LABELS: Record<Region, string> = {
  north: "Miền Bắc",
  central: "Miền Trung",
  south: "Miền Nam",
};

export type ProvinceKind = "city" | "province";

export type Province = {
  readonly code: string;
  readonly name: string;
  readonly kind: ProvinceKind;
  readonly region: Region;
};

export const PROVINCES = [
  // 6 centrally-run cities
  { code: "HN", name: "Hà Nội", kind: "city", region: "north" },
  { code: "HUE", name: "Huế", kind: "city", region: "central" },
  { code: "HP", name: "Hải Phòng", kind: "city", region: "north" },
  { code: "DNG", name: "Đà Nẵng", kind: "city", region: "central" },
  { code: "HCM", name: "TP. Hồ Chí Minh", kind: "city", region: "south" },
  { code: "CT", name: "Cần Thơ", kind: "city", region: "south" },
  // 28 provinces
  { code: "LCH", name: "Lai Châu", kind: "province", region: "north" },
  { code: "DB", name: "Điện Biên", kind: "province", region: "north" },
  { code: "SL", name: "Sơn La", kind: "province", region: "north" },
  { code: "LS", name: "Lạng Sơn", kind: "province", region: "north" },
  { code: "QNI", name: "Quảng Ninh", kind: "province", region: "north" },
  { code: "TH", name: "Thanh Hóa", kind: "province", region: "north" },
  { code: "NA", name: "Nghệ An", kind: "province", region: "north" },
  { code: "HT", name: "Hà Tĩnh", kind: "province", region: "north" },
  { code: "CB", name: "Cao Bằng", kind: "province", region: "north" },
  { code: "TQ", name: "Tuyên Quang", kind: "province", region: "north" },
  { code: "LCI", name: "Lào Cai", kind: "province", region: "north" },
  { code: "TN", name: "Thái Nguyên", kind: "province", region: "north" },
  { code: "PT", name: "Phú Thọ", kind: "province", region: "north" },
  { code: "BN", name: "Bắc Ninh", kind: "province", region: "north" },
  { code: "HY", name: "Hưng Yên", kind: "province", region: "north" },
  { code: "NB", name: "Ninh Bình", kind: "province", region: "north" },
  { code: "QT", name: "Quảng Trị", kind: "province", region: "central" },
  { code: "QNG", name: "Quảng Ngãi", kind: "province", region: "central" },
  { code: "GL", name: "Gia Lai", kind: "province", region: "central" },
  { code: "KH", name: "Khánh Hòa", kind: "province", region: "central" },
  { code: "LD", name: "Lâm Đồng", kind: "province", region: "central" },
  { code: "DLK", name: "Đắk Lắk", kind: "province", region: "central" },
  { code: "DNI", name: "Đồng Nai", kind: "province", region: "south" },
  { code: "TNI", name: "Tây Ninh", kind: "province", region: "south" },
  { code: "VL", name: "Vĩnh Long", kind: "province", region: "south" },
  { code: "DT", name: "Đồng Tháp", kind: "province", region: "south" },
  { code: "CM", name: "Cà Mau", kind: "province", region: "south" },
  { code: "AG", name: "An Giang", kind: "province", region: "south" },
] as const satisfies readonly Province[];

export type ProvinceCode = (typeof PROVINCES)[number]["code"];

/** Codes as a non-empty tuple, ready for `z.enum(PROVINCE_CODES)`. */
export const PROVINCE_CODES = PROVINCES.map((p) => p.code) as [
  ProvinceCode,
  ...ProvinceCode[],
];

const BY_CODE: ReadonlyMap<string, Province> = new Map(
  PROVINCES.map((p) => [p.code, p]),
);

export function isProvinceCode(code: string): code is ProvinceCode {
  return BY_CODE.has(code);
}

/** Province by code (case-insensitive, trimmed), or `undefined`. */
export function findProvince(code: string): Province | undefined {
  return BY_CODE.get(code.trim().toUpperCase());
}

/** Province by code; throws for an unknown code (data bug, not user input). */
export function getProvince(code: string): Province {
  const province = findProvince(code);
  if (!province) throw new Error(`Unknown province code: ${code}`);
  return province;
}

/** For `<select>`: cities first, then provinces, each group in Vietnamese order. */
export const PROVINCES_FOR_SELECT: readonly Province[] = [...PROVINCES].sort(
  (a, b) =>
    a.kind === b.kind
      ? a.name.localeCompare(b.name, "vi")
      : a.kind === "city"
        ? -1
        : 1,
);
