/**
 * Seed catalog (PLAN 11): categories, fictional brands, ~46 products with
 * variants, filter attributes, spec tables and generated SVG pictures.
 *
 * Brands are invented on purpose (no real trademarks). Switch names such as
 * Gateron/Kailh are used only to describe the switch type, as PLAN 11 allows.
 * All prices are whole VND.
 */
import type { ProductStatus } from "@/lib/domain/enums";
import type { ProductSpec, VariantOptions } from "@/lib/db/schema";

import {
  coiledCableSvg,
  keyboardSideSvg,
  keyboardTopSvg,
  keycapDetailSvg,
  keycapSetSvg,
  lubeKitSvg,
  mousePadDetailSvg,
  mousePadSvg,
  pullerSvg,
  switchSvg,
  switchTopSvg,
  wristRestSideSvg,
  wristRestSvg,
  type KeyboardColors,
  type KeyboardLayout,
  type KeycapColors,
  type PadPattern,
  type SwitchColors,
  type WristRestFinish,
} from "./svg";

// ---------------------------------------------------------------------------
// Categories and brands

export type CategoryDef = {
  slug: string;
  name: string;
  description: string;
  parent?: string;
  sort: number;
};

export const CATEGORIES: CategoryDef[] = [
  {
    slug: "ban-phim",
    name: "Bàn phím",
    sort: 1,
    description:
      "Bàn phím cơ từ 60% đến full-size, có dây và không dây, nhiều bản hot-swap.",
  },
  {
    slug: "ban-phim-60-65",
    name: "Bàn phím 60–65%",
    parent: "ban-phim",
    sort: 1,
    description:
      "Gọn nhất: bỏ hàng F và cụm phím điều hướng, 65% giữ lại phím mũi tên.",
  },
  {
    slug: "ban-phim-75",
    name: "Bàn phím 75%",
    parent: "ban-phim",
    sort: 2,
    description: "Đủ hàng F và phím mũi tên, ngắn hơn TKL khoảng 4cm.",
  },
  {
    slug: "ban-phim-tkl",
    name: "Bàn phím TKL",
    parent: "ban-phim",
    sort: 3,
    description: "Tenkeyless: bố cục đầy đủ, chỉ bỏ cụm phím số.",
  },
  {
    slug: "ban-phim-full-size",
    name: "Bàn phím Full-size",
    parent: "ban-phim",
    sort: 4,
    description: "Có cụm phím số, hợp kế toán, nhập liệu và bàn làm việc rộng.",
  },
  {
    slug: "switch",
    name: "Switch",
    sort: 2,
    description:
      "Switch đóng gói 35, 70, 90 con cho bàn phím hot-swap 3 pin và 5 pin.",
  },
  {
    slug: "keycap",
    name: "Keycap",
    sort: 3,
    description: "Bộ keycap PBT và ABS, chân MX, layout ANSI.",
  },
  {
    slug: "ke-tay",
    name: "Kê tay",
    sort: 4,
    description: "Kê tay gỗ, resin và da cho bàn phím 60% tới full-size.",
  },
  {
    slug: "lot-chuot",
    name: "Lót chuột",
    sort: 5,
    description:
      "Lót chuột vải đế cao su, viền may, từ size S tới XL trải cả bàn.",
  },
  {
    slug: "cap-phu-kien",
    name: "Cáp & phụ kiện",
    sort: 6,
    description: "Cáp xoắn USB-C, dụng cụ nhổ keycap, bộ lube switch.",
  },
];

export type BrandKey =
  | "ferrum-labs"
  | "nordkey"
  | "kitsune-works"
  | "slate-co"
  | "mono-supply"
  | "pebble-audio";

export const BRANDS: Array<{
  slug: BrandKey;
  name: string;
  description: string;
}> = [
  {
    slug: "ferrum-labs",
    name: "Ferrum Labs",
    description:
      "Vỏ nhôm CNC, gasket mount, mạch ba chế độ. Làm ít mẫu, làm kỹ từng mẫu.",
  },
  {
    slug: "nordkey",
    name: "Nordkey",
    description:
      "Bàn phím nhựa gọn nhẹ, pin lâu, giá dễ chịu cho người mới chơi phím cơ.",
  },
  {
    slug: "kitsune-works",
    name: "Kitsune Works",
    description:
      "Xưởng nhỏ chuyên layout 60–75%, keycap tự thiết kế và kê tay resin đổ tay.",
  },
  {
    slug: "slate-co",
    name: "Slate & Co.",
    description:
      "Bàn phím văn phòng TKL, full-size và kê tay gỗ cho bàn làm việc.",
  },
  {
    slug: "mono-supply",
    name: "Mono Supply",
    description:
      "Switch đóng gói, keycap, cáp và dụng cụ. Đồ dùng hằng ngày, giá thẳng.",
  },
  {
    slug: "pebble-audio",
    name: "Pebble Audio",
    description: "Dòng Hush tiêu âm kỹ, gõ êm cho phòng làm việc chung.",
  },
];

// ---------------------------------------------------------------------------
// Product model

export type ImageDef = { file: string; alt: string; svg: string };

export type VariantDef = {
  sku: string;
  name: string;
  options: VariantOptions;
  price: number;
  compareAtPrice?: number;
  /** Stock wanted at the end of the seed (after the seeded order history). */
  targetStock: number;
  weightG: number;
  /** Index into the product's `images`. */
  imageIndex?: number;
  isActive?: boolean;
};

export type ProductKind =
  "keyboard" | "switch" | "keycap" | "wrist-rest" | "mouse-pad" | "accessory";

export type ProductDef = {
  slug: string;
  name: string;
  kind: ProductKind;
  brand: BrandKey;
  category: string;
  status: ProductStatus;
  shortDescription: string;
  description: string;
  specs: ProductSpec[];
  attributes: Array<[string, string]>;
  /** Days before the seed time; `null` for drafts. */
  publishedDaysAgo: number | null;
  images: ImageDef[];
  variants: VariantDef[];
};

// ---------------------------------------------------------------------------
// Switches and colours used by keyboards

export type SwitchKey = "GYP" | "GBR" | "GRD" | "GMY" | "KBW" | "KBJ" | "KSS";

type SwitchInfo = {
  name: string;
  type: "Linear" | "Tactile" | "Clicky";
  force: string;
  travel: string;
  actuation: string;
  feel: string;
  colors: SwitchColors;
};

export const SWITCHES: Record<SwitchKey, SwitchInfo> = {
  GYP: {
    name: "Gateron Yellow Pro",
    type: "Linear",
    force: "50g",
    travel: "4.0mm",
    actuation: "2.0mm",
    feel: "linear, lực nhấn 50g, lube sẵn từ nhà máy nên êm và đều tay",
    colors: {
      housingTop: "#F2C230",
      housingBottom: "#2B2B2B",
      stem: "#F2C230",
    },
  },
  GBR: {
    name: "Gateron Brown",
    type: "Tactile",
    force: "55g",
    travel: "4.0mm",
    actuation: "2.0mm",
    feel: "tactile, có khấc nhẹ giữa hành trình, gõ văn bản không mỏi",
    colors: {
      housingTop: "#3A3A3A",
      housingBottom: "#2B2B2B",
      stem: "#7A4A2A",
    },
  },
  GRD: {
    name: "Gateron Red",
    type: "Linear",
    force: "45g",
    travel: "4.0mm",
    actuation: "2.0mm",
    feel: "linear nhẹ 45g, hợp người gõ nhanh và chơi game",
    colors: {
      housingTop: "#3A3A3A",
      housingBottom: "#2B2B2B",
      stem: "#C8302A",
    },
  },
  GMY: {
    name: "Gateron Milky Yellow",
    type: "Linear",
    force: "50g",
    travel: "4.0mm",
    actuation: "2.0mm",
    feel: "linear 50g, vỏ sữa cho tiếng gõ trầm và tròn",
    colors: {
      housingTop: "#EDE6D3",
      housingBottom: "#EDE6D3",
      stem: "#F2D46A",
    },
  },
  KBW: {
    name: "Kailh Box White",
    type: "Clicky",
    force: "50g",
    travel: "3.6mm",
    actuation: "1.8mm",
    feel: "clicky, tiếng click gọn và sáng, stem hộp chống bụi",
    colors: {
      housingTop: "#D9D9D4",
      housingBottom: "#2B2B2B",
      stem: "#F5F5F0",
    },
  },
  KBJ: {
    name: "Kailh Box Jade",
    type: "Clicky",
    force: "60g",
    travel: "3.6mm",
    actuation: "1.8mm",
    feel: "clicky nặng tay 60g, click dày, hợp người thích gõ mạnh",
    colors: {
      housingTop: "#D9D9D4",
      housingBottom: "#2B2B2B",
      stem: "#2E8B6E",
    },
  },
  KSS: {
    name: "Kailh Silver Speed",
    type: "Linear",
    force: "40g",
    travel: "3.5mm",
    actuation: "1.1mm",
    feel: "linear 40g, điểm kích hoạt 1.1mm, nhạy cho game",
    colors: {
      housingTop: "#3A3A3A",
      housingBottom: "#2B2B2B",
      stem: "#B8B8B8",
    },
  },
};

export type ColorKey = "WH" | "BK" | "GR" | "BE" | "OL" | "OR";

export const COLORS: Record<
  ColorKey,
  { name: string; colors: KeyboardColors }
> = {
  WH: {
    name: "Trắng",
    colors: { case: "#E4E1D8", keycap: "#F7F5EF", mod: "#D3CFC3" },
  },
  BK: {
    name: "Đen",
    colors: { case: "#26262A", keycap: "#3A3A3F", mod: "#1E1E22" },
  },
  GR: {
    name: "Xám",
    colors: { case: "#8E9096", keycap: "#D2D3D6", mod: "#6F7177" },
  },
  BE: {
    name: "Be",
    colors: { case: "#D8C9A8", keycap: "#EFE6D2", mod: "#B9A882" },
  },
  OL: {
    name: "Xanh rêu",
    colors: { case: "#4F5E46", keycap: "#E7E3D6", mod: "#6E7D62" },
  },
  OR: {
    name: "Cam",
    colors: { case: "#E8E2D6", keycap: "#F3EFE6", mod: "#F08A5D" },
  },
};

// ---------------------------------------------------------------------------
// Keyboards

const LAYOUT_INFO: Record<
  KeyboardLayout,
  { category: string; keys: number; size: string; label: string }
> = {
  "60%": {
    category: "ban-phim-60-65",
    keys: 61,
    size: "295 × 105 × 38 mm",
    label: "60%",
  },
  "65%": {
    category: "ban-phim-60-65",
    keys: 68,
    size: "315 × 105 × 38 mm",
    label: "65%",
  },
  "75%": {
    category: "ban-phim-75",
    keys: 84,
    size: "325 × 140 × 40 mm",
    label: "75%",
  },
  TKL: {
    category: "ban-phim-tkl",
    keys: 87,
    size: "360 × 140 × 40 mm",
    label: "TKL",
  },
  Full: {
    category: "ban-phim-full-size",
    keys: 104,
    size: "440 × 140 × 40 mm",
    label: "Full",
  },
};

type Connectivity = "Có dây" | "Bluetooth" | "2.4GHz";

type KeyboardInput = {
  code: string;
  slug: string;
  model: string;
  brand: BrandKey;
  layout: KeyboardLayout;
  connectivity: Connectivity[];
  hotswap: boolean;
  mount: "Gasket" | "Tray" | "Top";
  material: "Nhôm" | "Nhựa";
  plate: string;
  keycap: "PBT" | "ABS";
  switches: SwitchKey[];
  colors: ColorKey[];
  price: number;
  /** Extra VND per switch (e.g. Box switches cost more). */
  switchSurcharge?: Partial<Record<SwitchKey, number>>;
  /** Strike-through price offset added on top of each variant price. */
  compareAtOffset?: number;
  weightG: number;
  battery?: string;
  blurb: string;
  notes: string;
  publishedDaysAgo: number | null;
  status?: ProductStatus;
  /** Target stock per variant SKU suffix (`GYP-WH`); others get the default. */
  stock?: Record<string, number>;
  defaultStock: number;
  inactive?: string[];
};

function connectivityText(list: Connectivity[]): string {
  if (list.length === 1)
    return "Chỉ có dây USB-C, không cần sạc, không lo trễ.";
  const wireless = list.filter((c) => c !== "Có dây").join(" và ");
  return `Có dây USB-C và ${wireless}; chuyển chế độ bằng công tắc ở mặt sau.`;
}

function keyboard(input: KeyboardInput): ProductDef {
  const layout = LAYOUT_INFO[input.layout];
  const name = `Bàn phím ${input.model}`;
  const images: ImageDef[] = input.colors.map((color) => ({
    file: `${input.slug}-${color.toLowerCase()}.svg`,
    alt: `${name} màu ${COLORS[color].name.toLowerCase()}, nhìn từ trên xuống`,
    svg: keyboardTopSvg(
      `${name} (${COLORS[color].name})`,
      input.layout,
      COLORS[color].colors,
    ),
  }));
  const firstColor = input.colors[0] ?? "WH";
  images.splice(1, 0, {
    file: `${input.slug}-side.svg`,
    alt: `${name}, nhìn ngang: góc gõ và profile keycap`,
    svg: keyboardSideSvg(`${name} (nhìn ngang)`, COLORS[firstColor].colors),
  });

  const variants: VariantDef[] = [];
  for (const sw of input.switches) {
    input.colors.forEach((color, colorIndex) => {
      const suffix = `${sw}-${color}`;
      const price = input.price + (input.switchSurcharge?.[sw] ?? 0);
      variants.push({
        sku: `${input.code}-${suffix}`,
        name: `${SWITCHES[sw].name} / ${COLORS[color].name}`,
        options: { Switch: SWITCHES[sw].name, Màu: COLORS[color].name },
        price,
        compareAtPrice: input.compareAtOffset
          ? price + input.compareAtOffset
          : undefined,
        targetStock: input.stock?.[suffix] ?? input.defaultStock,
        weightG: input.weightG,
        imageIndex: colorIndex === 0 ? 0 : colorIndex + 1,
        isActive: !(input.inactive ?? []).includes(suffix),
      });
    });
  }

  const switchTypes = [...new Set(input.switches.map((s) => SWITCHES[s].type))];
  const switchLines = input.switches
    .map((s) => `- **${SWITCHES[s].name}**: ${SWITCHES[s].feel}.`)
    .join("\n");
  const inBox = [
    "bàn phím",
    "cáp USB-C bọc dù 1,5m",
    "dụng cụ nhổ keycap",
    ...(input.hotswap ? ["dụng cụ nhổ switch"] : []),
    ...(input.connectivity.includes("2.4GHz") ? ["receiver 2.4GHz"] : []),
  ].join(", ");

  return {
    slug: input.slug,
    name,
    kind: "keyboard",
    brand: input.brand,
    category: layout.category,
    status: input.status ?? "active",
    shortDescription: input.blurb,
    description: [
      input.notes,
      `**Switch có sẵn**\n\n${switchLines}`,
      `**Kết nối.** ${connectivityText(input.connectivity)}${input.battery ? ` Pin ${input.battery}.` : ""}`,
      input.hotswap
        ? "**Hot-swap 5 pin.** Đổi switch không cần hàn, cắm được cả switch 3 pin."
        : "**Switch hàn mạch.** Bền, ít lỏng chân, nhưng muốn đổi switch phải hàn lại.",
      `**Trong hộp:** ${inBox}.`,
    ].join("\n\n"),
    specs: [
      {
        group: "Chung",
        label: "Layout",
        value: `${layout.label} (${layout.keys} phím, ANSI)`,
      },
      {
        group: "Chung",
        label: "Kết nối",
        value: input.connectivity.join(", "),
      },
      { group: "Chung", label: "Pin", value: input.battery ?? "Không có pin" },
      { group: "Chung", label: "Tương thích", value: "Windows, macOS, Linux" },
      { group: "Cấu tạo", label: "Kiểu mount", value: input.mount },
      { group: "Cấu tạo", label: "Vỏ", value: input.material },
      { group: "Cấu tạo", label: "Plate", value: input.plate },
      {
        group: "Cấu tạo",
        label: "Keycap",
        value: `${input.keycap}, profile Cherry`,
      },
      {
        group: "Switch",
        label: "Hot-swap",
        value: input.hotswap ? "Có, 5 pin" : "Không, hàn mạch",
      },
      {
        group: "Switch",
        label: "Tùy chọn switch",
        value: input.switches.map((s) => SWITCHES[s].name).join(", "),
      },
      { group: "Kích thước", label: "Kích thước", value: layout.size },
      {
        group: "Kích thước",
        label: "Trọng lượng",
        value: `${input.weightG.toLocaleString("vi-VN")} g`,
      },
    ],
    attributes: [
      ["layout", input.layout],
      ...input.connectivity.map((c): [string, string] => ["connectivity", c]),
      ["hotswap", input.hotswap ? "Có" : "Không"],
      ...switchTypes.map((t): [string, string] => ["switch_type", t]),
      ["mount", input.mount],
      ["material", input.material],
    ],
    publishedDaysAgo: input.publishedDaysAgo,
    images,
    variants,
  };
}

const TRI_MODE: Connectivity[] = ["Có dây", "Bluetooth", "2.4GHz"];

const KEYBOARDS: ProductDef[] = [
  // 60-65%
  keyboard({
    code: "NK-N60A",
    slug: "nordkey-n60-air",
    model: "Nordkey N60 Air",
    brand: "nordkey",
    layout: "60%",
    connectivity: ["Có dây", "Bluetooth"],
    hotswap: true,
    mount: "Tray",
    material: "Nhựa",
    plate: "Thép",
    keycap: "PBT",
    switches: ["GYP", "GBR"],
    colors: ["WH", "BK"],
    price: 1_190_000,
    weightG: 620,
    battery: "3.000 mAh, khoảng 2 tuần mỗi lần sạc",
    blurb:
      "60% không dây, nặng 620g, bỏ balo đi làm vẫn nhẹ. Keycap PBT, hot-swap 5 pin.",
    notes:
      "N60 Air dành cho người mang bàn phím theo người: vỏ nhựa ABS dày, plate thép, chân gập hai nấc. Không có hàng F nên phím tắt dùng qua lớp Fn.",
    publishedDaysAgo: 160,
    defaultStock: 18,
    inactive: ["GBR-BK"],
  }),
  keyboard({
    code: "KW-K60",
    slug: "kitsune-works-kit-60",
    model: "Kitsune Works Kit-60",
    brand: "kitsune-works",
    layout: "60%",
    connectivity: ["Có dây"],
    hotswap: true,
    mount: "Gasket",
    material: "Nhôm",
    plate: "Polycarbonate",
    keycap: "PBT",
    switches: ["GYP", "KBW", "GMY"],
    colors: ["GR", "BE"],
    price: 2_290_000,
    switchSurcharge: { KBW: 50_000 },
    weightG: 1_250,
    blurb: "Kit 60% vỏ nhôm, gasket mount, plate PC mềm. Gõ đầm, tiếng trầm.",
    notes:
      "Kit-60 là mẫu 60% đầu tiên của Kitsune Works: vỏ nhôm hai mảnh, đệm gasket poron, foam đáy và foam giữa plate. Bản chỉ có dây để giữ mạch đơn giản và độ trễ thấp.",
    publishedDaysAgo: 140,
    defaultStock: 9,
    stock: { "KBW-BE": 0 },
  }),
  keyboard({
    code: "MS-M60L",
    slug: "mono-supply-m60-lite",
    model: "Mono Supply M60 Lite",
    brand: "mono-supply",
    layout: "60%",
    connectivity: ["Có dây"],
    hotswap: false,
    mount: "Tray",
    material: "Nhựa",
    plate: "Thép",
    keycap: "ABS",
    switches: ["GRD", "GBR"],
    colors: ["BK"],
    price: 890_000,
    weightG: 560,
    blurb:
      "60% có dây giá mềm, switch hàn mạch. Hợp làm bàn phím thứ hai ở văn phòng.",
    notes:
      "M60 Lite giữ mọi thứ ở mức cơ bản: vỏ nhựa, plate thép, keycap ABS double-shot. Đợt hàng này đã bán hết, shop đang chờ lô mới.",
    publishedDaysAgo: 200,
    defaultStock: 0,
  }),
  keyboard({
    code: "FL-F65",
    slug: "ferrum-labs-f65",
    model: "Ferrum Labs F65",
    brand: "ferrum-labs",
    layout: "65%",
    connectivity: TRI_MODE,
    hotswap: true,
    mount: "Gasket",
    material: "Nhôm",
    plate: "Nhôm",
    keycap: "PBT",
    switches: ["GYP", "GBR", "KBW"],
    colors: ["GR", "BK", "WH"],
    price: 3_290_000,
    switchSurcharge: { KBW: 60_000 },
    weightG: 1_650,
    battery: "4.000 mAh, khoảng 3 tuần khi tắt đèn",
    blurb:
      "65% vỏ nhôm CNC, ba chế độ kết nối, gasket mount. Nặng 1,65kg, không xê dịch trên bàn.",
    notes:
      "F65 giữ phím mũi tên và cột phím điều hướng bên phải trong thân 65%. Vỏ nhôm anodize, đáy có tạ đồng, đệm gasket silicone.",
    publishedDaysAgo: 120,
    defaultStock: 12,
    stock: { "KBW-WH": 0, "GBR-WH": 3 },
  }),
  keyboard({
    code: "NK-N65W",
    slug: "nordkey-n65-wireless",
    model: "Nordkey N65 Wireless",
    brand: "nordkey",
    layout: "65%",
    connectivity: TRI_MODE,
    hotswap: true,
    mount: "Gasket",
    material: "Nhựa",
    plate: "FR4",
    keycap: "PBT",
    switches: ["GYP", "GMY"],
    colors: ["BE", "WH"],
    price: 1_590_000,
    compareAtOffset: 200_000,
    weightG: 780,
    battery: "4.000 mAh",
    blurb:
      "65% ba chế độ, plate FR4, keycap PBT. Đang giảm 200.000₫ so với giá niêm yết.",
    notes:
      "N65 Wireless là bản 65% bán chạy của Nordkey: gasket bằng dải silicone, plate FR4 hơi dẻo, foam IXPE dưới PCB cho tiếng gõ gọn.",
    publishedDaysAgo: 95,
    defaultStock: 25,
  }),
  keyboard({
    code: "PA-H65",
    slug: "pebble-audio-hush-65",
    model: "Pebble Audio Hush 65",
    brand: "pebble-audio",
    layout: "65%",
    connectivity: ["Có dây", "Bluetooth"],
    hotswap: true,
    mount: "Gasket",
    material: "Nhựa",
    plate: "Polycarbonate",
    keycap: "PBT",
    switches: ["GMY", "GBR"],
    colors: ["OL", "WH"],
    price: 1_790_000,
    weightG: 900,
    battery: "3.000 mAh",
    blurb: "65% tiêu âm năm lớp foam, gõ êm cho phòng làm việc chung.",
    notes:
      "Hush 65 nhồi đủ foam đáy, foam PCB, foam plate, tape mod và miếng tiêu âm space bar. Tiếng gõ trầm, không vang vỏ.",
    publishedDaysAgo: 75,
    defaultStock: 14,
  }),
  // 75%
  keyboard({
    code: "FL-F75P",
    slug: "ferrum-labs-f75-pro",
    model: "Ferrum Labs F75 Pro",
    brand: "ferrum-labs",
    layout: "75%",
    connectivity: TRI_MODE,
    hotswap: true,
    mount: "Gasket",
    material: "Nhôm",
    plate: "Nhôm",
    keycap: "PBT",
    switches: ["GYP", "GBR", "KBW"],
    colors: ["GR", "BK", "BE"],
    price: 2_890_000,
    switchSurcharge: { KBW: 60_000 },
    weightG: 1_720,
    battery: "4.000 mAh, khoảng 3 tuần khi tắt đèn",
    blurb:
      "75% vỏ nhôm, núm xoay âm lượng, ba chế độ kết nối. Switch Gateron Yellow Pro lube sẵn.",
    notes:
      "F75 Pro là mẫu shop hay gợi ý cho người nâng cấp lần đầu: đủ hàng F, có núm xoay chỉnh âm lượng, vỏ nhôm nặng nên gõ không rung.",
    publishedDaysAgo: 110,
    defaultStock: 16,
    stock: { "KBW-BE": 0, "GBR-BE": 2 },
  }),
  keyboard({
    code: "KW-K75",
    slug: "kitsune-works-kit-75",
    model: "Kitsune Works Kit-75",
    brand: "kitsune-works",
    layout: "75%",
    connectivity: TRI_MODE,
    hotswap: true,
    mount: "Gasket",
    material: "Nhôm",
    plate: "Polycarbonate",
    keycap: "PBT",
    switches: ["GMY", "GBR"],
    colors: ["OR", "WH"],
    price: 2_490_000,
    weightG: 1_480,
    battery: "4.000 mAh",
    blurb:
      "75% vỏ nhôm phối cam, plate PC, gasket mount. Tiếng gõ trầm kiểu thocky.",
    notes:
      "Kit-75 có núm xoay nhôm, phím Esc cam đi kèm, foam poron giữa plate và PCB. Bản Cam phối keycap kem và phím chức năng cam nhạt.",
    publishedDaysAgo: 60,
    defaultStock: 11,
  }),
  keyboard({
    code: "NK-N75",
    slug: "nordkey-n75",
    model: "Nordkey N75",
    brand: "nordkey",
    layout: "75%",
    connectivity: ["Có dây", "Bluetooth"],
    hotswap: true,
    mount: "Tray",
    material: "Nhựa",
    plate: "Thép",
    keycap: "PBT",
    switches: ["GYP", "GRD", "GBR"],
    colors: ["WH", "BK"],
    price: 1_290_000,
    compareAtOffset: 200_000,
    weightG: 840,
    battery: "3.000 mAh",
    blurb:
      "75% Bluetooth giá dễ tiếp cận, keycap PBT, hot-swap. Mẫu bán chạy nhất của Nordkey.",
    notes:
      "N75 lấy bố cục 75% gọn, thêm Bluetooth 5.1 kết nối được ba thiết bị. Plate thép nên gõ chắc tay, foam đáy dày.",
    publishedDaysAgo: 150,
    defaultStock: 30,
    stock: { "GRD-BK": 4 },
  }),
  keyboard({
    code: "MS-M75",
    slug: "mono-supply-m75-wired",
    model: "Mono Supply M75 Wired",
    brand: "mono-supply",
    layout: "75%",
    connectivity: ["Có dây"],
    hotswap: true,
    mount: "Gasket",
    material: "Nhựa",
    plate: "FR4",
    keycap: "PBT",
    switches: ["GYP", "GBR"],
    colors: ["BK", "GR"],
    price: 1_090_000,
    weightG: 860,
    blurb: "75% chỉ có dây, gasket mount, hot-swap. Không pin, không cần sạc.",
    notes:
      "M75 Wired dành cho bàn cố định: cắm dây là dùng, polling 1000Hz. Gasket mount và plate FR4 cho cảm giác mềm hơn tray mount.",
    publishedDaysAgo: 85,
    defaultStock: 20,
  }),
  keyboard({
    code: "SC-D75",
    slug: "slate-co-desk-75",
    model: "Slate & Co. Desk 75",
    brand: "slate-co",
    layout: "75%",
    connectivity: TRI_MODE,
    hotswap: false,
    mount: "Tray",
    material: "Nhựa",
    plate: "Thép",
    keycap: "ABS",
    switches: ["GBR", "KBW"],
    colors: ["GR"],
    price: 990_000,
    weightG: 760,
    battery: "2.000 mAh",
    blurb:
      "75% ba chế độ dưới 1 triệu, switch hàn mạch, keycap ABS. Đủ dùng cho văn phòng.",
    notes:
      "Desk 75 là bàn phím văn phòng của Slate & Co.: ba chế độ kết nối, phím đa phương tiện in sẵn trên hàng F, chân gập.",
    publishedDaysAgo: 130,
    defaultStock: 22,
  }),
  keyboard({
    code: "FL-F75T",
    slug: "ferrum-labs-f75-titan",
    model: "Ferrum Labs F75 Titan",
    brand: "ferrum-labs",
    layout: "75%",
    connectivity: TRI_MODE,
    hotswap: true,
    mount: "Top",
    material: "Nhôm",
    plate: "Đồng thau",
    keycap: "PBT",
    switches: ["GYP", "KBW", "GMY"],
    colors: ["BK", "GR"],
    price: 4_500_000,
    weightG: 2_150,
    battery: "4.000 mAh",
    blurb:
      "75% top mount, plate đồng thau, vỏ nhôm 2,15kg. Bản cao cấp nhất của Ferrum Labs.",
    notes:
      "F75 Titan làm theo số lượng nhỏ: vỏ nhôm phay CNC, top mount với plate đồng thau cho tiếng gõ sáng và chắc. Mỗi chiếc có số seri khắc ở đáy.",
    publishedDaysAgo: 45,
    defaultStock: 5,
    stock: { "KBW-GR": 1 },
  }),
  keyboard({
    code: "PA-H75",
    slug: "pebble-audio-hush-75",
    model: "Pebble Audio Hush 75",
    brand: "pebble-audio",
    layout: "75%",
    connectivity: ["Có dây", "Bluetooth"],
    hotswap: true,
    mount: "Gasket",
    material: "Nhựa",
    plate: "Polycarbonate",
    keycap: "PBT",
    switches: ["GMY", "GBR"],
    colors: ["BE", "OL"],
    price: 1_890_000,
    weightG: 980,
    battery: "3.000 mAh",
    blurb:
      "75% tiêu âm, Bluetooth, keycap PBT. Gõ êm, đồng nghiệp ngồi cạnh không phàn nàn.",
    notes:
      "Hush 75 dùng chung công thức tiêu âm với Hush 65, thêm hàng F và núm xoay. Space bar có miếng foam riêng nên không lọc xọc.",
    publishedDaysAgo: 20,
    defaultStock: 15,
  }),
  keyboard({
    code: "KW-K75L",
    slug: "kitsune-works-kit-75-lite",
    model: "Kitsune Works Kit-75 Lite",
    brand: "kitsune-works",
    layout: "75%",
    connectivity: ["Có dây", "2.4GHz"],
    hotswap: true,
    mount: "Gasket",
    material: "Nhựa",
    plate: "Polycarbonate",
    keycap: "PBT",
    switches: ["GYP", "GRD"],
    colors: ["WH", "OR"],
    price: 1_490_000,
    weightG: 920,
    battery: "3.000 mAh",
    blurb:
      "Bản nhựa của Kit-75: có dây và 2.4GHz, không Bluetooth. Độ trễ thấp cho game.",
    notes:
      "Kit-75 Lite bỏ vỏ nhôm và Bluetooth để giữ giá, giữ nguyên gasket mount và plate PC. Receiver 2.4GHz cắm ở cổng USB của máy.",
    publishedDaysAgo: 12,
    defaultStock: 18,
  }),
  // TKL
  keyboard({
    code: "SC-OTKL",
    slug: "slate-co-office-tkl",
    model: "Slate & Co. Office TKL",
    brand: "slate-co",
    layout: "TKL",
    connectivity: ["Có dây"],
    hotswap: false,
    mount: "Tray",
    material: "Nhựa",
    plate: "Thép",
    keycap: "ABS",
    switches: ["GRD", "GBR"],
    colors: ["BK", "GR"],
    price: 1_190_000,
    weightG: 1_050,
    blurb: "TKL có dây cho văn phòng, switch hàn mạch, keycap ABS double-shot.",
    notes:
      "Office TKL đủ cụm phím điều hướng, không có phím số. Dây cáp liền, có rãnh đi dây ba hướng ở đáy.",
    publishedDaysAgo: 180,
    defaultStock: 24,
  }),
  keyboard({
    code: "FL-F87",
    slug: "ferrum-labs-f87",
    model: "Ferrum Labs F87",
    brand: "ferrum-labs",
    layout: "TKL",
    connectivity: TRI_MODE,
    hotswap: true,
    mount: "Gasket",
    material: "Nhôm",
    plate: "Nhôm",
    keycap: "PBT",
    switches: ["GYP", "GBR", "KBW"],
    colors: ["GR", "BK"],
    price: 3_490_000,
    switchSurcharge: { KBW: 60_000 },
    weightG: 2_050,
    battery: "5.000 mAh",
    blurb:
      "TKL vỏ nhôm, gasket mount, ba chế độ. Đủ cụm điều hướng cho người làm đồ hoạ.",
    notes:
      "F87 là bản TKL của dòng F: cùng kết cấu gasket với F75 Pro, pin 5.000 mAh, cổng USB-C đặt giữa.",
    publishedDaysAgo: 100,
    defaultStock: 8,
  }),
  keyboard({
    code: "NK-N87",
    slug: "nordkey-n87",
    model: "Nordkey N87",
    brand: "nordkey",
    layout: "TKL",
    connectivity: ["Có dây", "Bluetooth"],
    hotswap: true,
    mount: "Tray",
    material: "Nhựa",
    plate: "Thép",
    keycap: "PBT",
    switches: ["GYP", "GBR"],
    colors: ["WH", "BK", "BE"],
    price: 1_490_000,
    weightG: 1_020,
    battery: "3.000 mAh",
    blurb: "TKL Bluetooth, keycap PBT, hot-swap. Ba màu vỏ.",
    notes:
      "N87 là bản TKL của N75: cùng mạch Bluetooth ba thiết bị, thêm cụm phím điều hướng đầy đủ.",
    publishedDaysAgo: 90,
    defaultStock: 17,
    stock: { "GBR-BE": 0 },
  }),
  keyboard({
    code: "KW-KTKL",
    slug: "kitsune-works-kit-tkl",
    model: "Kitsune Works Kit-TKL",
    brand: "kitsune-works",
    layout: "TKL",
    connectivity: ["Có dây"],
    hotswap: true,
    mount: "Top",
    material: "Nhôm",
    plate: "Nhôm",
    keycap: "PBT",
    switches: ["GMY", "KBJ"],
    colors: ["OL", "GR"],
    price: 2_690_000,
    switchSurcharge: { KBJ: 80_000 },
    weightG: 1_900,
    blurb:
      "TKL top mount vỏ nhôm, chỉ có dây. Có bản switch Kailh Box Jade cho ai thích click.",
    notes:
      "Kit-TKL dùng top mount truyền thống, plate nhôm, tiếng gõ sáng và rõ. Bản Xanh rêu phối keycap kem.",
    publishedDaysAgo: 55,
    defaultStock: 7,
  }),
  keyboard({
    code: "MS-M87",
    slug: "mono-supply-m87",
    model: "Mono Supply M87",
    brand: "mono-supply",
    layout: "TKL",
    connectivity: ["Có dây"],
    hotswap: false,
    mount: "Tray",
    material: "Nhựa",
    plate: "Thép",
    keycap: "ABS",
    switches: ["GRD", "KBW"],
    colors: ["BK"],
    price: 790_000,
    weightG: 980,
    blurb: "TKL có dây giá rẻ nhất shop, switch hàn mạch.",
    notes:
      "M87 làm đúng việc của một bàn phím cơ: switch Gateron Red hoặc Kailh Box White hàn sẵn, keycap ABS, cáp liền.",
    publishedDaysAgo: 210,
    defaultStock: 26,
  }),
  // Full-size
  keyboard({
    code: "SC-L104",
    slug: "slate-co-ledger-104",
    model: "Slate & Co. Ledger 104",
    brand: "slate-co",
    layout: "Full",
    connectivity: ["Có dây"],
    hotswap: false,
    mount: "Tray",
    material: "Nhựa",
    plate: "Thép",
    keycap: "ABS",
    switches: ["GRD", "GBR"],
    colors: ["BK", "GR"],
    price: 1_290_000,
    weightG: 1_200,
    blurb:
      "Full-size có dây, phím số đầy đủ, chữ in to dễ nhìn. Hợp kế toán và nhập liệu.",
    notes:
      "Ledger 104 in ký tự cỡ lớn, phím số có phím 00. Chân gập hai nấc, cáp liền 1,8m.",
    publishedDaysAgo: 170,
    defaultStock: 21,
  }),
  keyboard({
    code: "NK-N104W",
    slug: "nordkey-n104-wireless",
    model: "Nordkey N104 Wireless",
    brand: "nordkey",
    layout: "Full",
    connectivity: TRI_MODE,
    hotswap: true,
    mount: "Tray",
    material: "Nhựa",
    plate: "Thép",
    keycap: "PBT",
    switches: ["GYP", "GBR", "KBW"],
    colors: ["WH", "BK"],
    price: 1_790_000,
    weightG: 1_250,
    battery: "5.000 mAh",
    blurb: "Full-size ba chế độ, hot-swap, keycap PBT. Pin 5.000 mAh.",
    notes:
      "N104 Wireless giữ phím số cho người làm bảng tính nhưng vẫn không dây. Có công tắc chuyển Win/Mac.",
    publishedDaysAgo: 80,
    defaultStock: 13,
  }),
  keyboard({
    code: "FL-F104",
    slug: "ferrum-labs-f104",
    model: "Ferrum Labs F104",
    brand: "ferrum-labs",
    layout: "Full",
    connectivity: TRI_MODE,
    hotswap: true,
    mount: "Gasket",
    material: "Nhôm",
    plate: "Nhôm",
    keycap: "PBT",
    switches: ["GYP", "GBR"],
    colors: ["GR", "BK"],
    price: 3_990_000,
    weightG: 2_400,
    battery: "6.000 mAh",
    blurb: "Full-size vỏ nhôm 2,4kg, gasket mount, ba chế độ. Phím số đầy đủ.",
    notes:
      "F104 là mẫu lớn nhất của Ferrum Labs. Đáy có hai tạ thép, gasket silicone cả hai mặt plate.",
    publishedDaysAgo: 65,
    defaultStock: 6,
  }),
  keyboard({
    code: "SC-L98",
    slug: "slate-co-ledger-98",
    model: "Slate & Co. Ledger 98",
    brand: "slate-co",
    layout: "Full",
    connectivity: ["Có dây", "Bluetooth"],
    hotswap: true,
    mount: "Gasket",
    material: "Nhựa",
    plate: "FR4",
    keycap: "PBT",
    switches: ["GMY", "GBR"],
    colors: ["BE", "WH"],
    price: 1_690_000,
    weightG: 1_150,
    battery: "4.000 mAh",
    blurb:
      "Bố cục 98 phím: có phím số nhưng ngắn gần bằng TKL. Bluetooth, gasket mount.",
    notes:
      "Ledger 98 dồn cụm phím số sát phần chữ, tiết kiệm chỗ cho chuột. Plate FR4, keycap PBT dye-sub.",
    publishedDaysAgo: 8,
    defaultStock: 12,
  }),
  keyboard({
    code: "PA-H104",
    slug: "pebble-audio-hush-104",
    model: "Pebble Audio Hush 104",
    brand: "pebble-audio",
    layout: "Full",
    connectivity: ["Có dây"],
    hotswap: true,
    mount: "Gasket",
    material: "Nhựa",
    plate: "Polycarbonate",
    keycap: "PBT",
    switches: ["GMY", "GBR"],
    colors: ["WH"],
    price: 1_590_000,
    weightG: 1_300,
    blurb: "Full-size tiêu âm, có dây. Gõ êm cả khi gõ số liên tục.",
    notes:
      "Hush 104 mang công thức foam năm lớp sang bố cục full-size. Phím số có stabilizer lube sẵn.",
    publishedDaysAgo: 40,
    defaultStock: 10,
  }),
  // Draft: not visible on the storefront yet.
  keyboard({
    code: "FL-F60",
    slug: "ferrum-labs-f60-prototype",
    model: "Ferrum Labs F60 (bản mẫu)",
    brand: "ferrum-labs",
    layout: "60%",
    connectivity: TRI_MODE,
    hotswap: true,
    mount: "Gasket",
    material: "Nhôm",
    plate: "Nhôm",
    keycap: "PBT",
    switches: ["GYP", "GBR"],
    colors: ["GR"],
    price: 2_590_000,
    weightG: 1_300,
    battery: "3.000 mAh",
    blurb: "Bản mẫu F60, chưa mở bán.",
    notes:
      "F60 đang chạy thử lô đầu, thông số có thể thay đổi trước khi mở bán.",
    publishedDaysAgo: null,
    status: "draft",
    defaultStock: 4,
  }),
];

// ---------------------------------------------------------------------------
// Switches (sold in packs)

type SwitchProductInput = {
  code: string;
  slug: string;
  sw: SwitchKey;
  brand: BrandKey;
  prices: [number, number, number];
  stock: [number, number, number];
  lubed: boolean;
  pins: string;
  blurb: string;
  publishedDaysAgo: number;
};

const PACKS = [35, 70, 90] as const;

function switchProduct(input: SwitchProductInput): ProductDef {
  const info = SWITCHES[input.sw];
  const name = `Switch ${info.name}`;
  return {
    slug: input.slug,
    name,
    kind: "switch",
    brand: input.brand,
    category: "switch",
    status: "active",
    shortDescription: input.blurb,
    description: [
      `${info.name}: ${info.feel}.`,
      `Gói 35 con để thay riêng cụm phím chữ hoặc làm dự phòng, gói 70 con đủ cho bàn phím 60–65%, gói 90 con đủ cho 75% và TKL. Full-size (104 phím) thì lấy gói 90 cộng gói 35.`,
      `Chân ${input.pins}, cắm được bàn phím hot-swap 3 pin và 5 pin${input.pins === "3 pin" ? " (với bàn phím 5 pin thì để trống hai lỗ nhựa)" : ""}.`,
    ].join("\n\n"),
    specs: [
      { group: "Switch", label: "Loại", value: info.type },
      { group: "Switch", label: "Lực nhấn", value: info.force },
      { group: "Switch", label: "Hành trình", value: info.travel },
      { group: "Switch", label: "Điểm kích hoạt", value: info.actuation },
      { group: "Switch", label: "Chân", value: input.pins },
      {
        group: "Switch",
        label: "Lube sẵn",
        value: input.lubed ? "Có" : "Không",
      },
      { group: "Đóng gói", label: "Số lượng", value: "35, 70 hoặc 90 con" },
    ],
    attributes: [["switch_type", info.type]],
    publishedDaysAgo: input.publishedDaysAgo,
    images: [
      {
        file: `${input.slug}.svg`,
        alt: `${name}, nhìn nghiêng`,
        svg: switchSvg(name, info.colors),
      },
      {
        file: `${input.slug}-top.svg`,
        alt: `${name}, nhìn từ trên: stem chữ thập`,
        svg: switchTopSvg(`${name} (nhìn từ trên)`, info.colors),
      },
    ],
    variants: PACKS.map((pack, i) => ({
      sku: `${input.code}-${pack}`,
      name: `Gói ${pack} con`,
      options: { Gói: `${pack} con` },
      price: input.prices[i] ?? 0,
      targetStock: input.stock[i] ?? 0,
      weightG: Math.round(pack * 2.6 + 20),
      imageIndex: 0,
    })),
  };
}

const SWITCH_PRODUCTS: ProductDef[] = [
  switchProduct({
    code: "SW-GYP",
    slug: "switch-gateron-yellow-pro",
    sw: "GYP",
    brand: "mono-supply",
    prices: [150_000, 280_000, 350_000],
    stock: [60, 40, 25],
    lubed: true,
    pins: "5 pin",
    blurb:
      "Linear 50g, lube sẵn. Switch êm, đều, giá dễ chịu nhất để thay cả bàn phím.",
    publishedDaysAgo: 190,
  }),
  switchProduct({
    code: "SW-GBR",
    slug: "switch-gateron-brown",
    sw: "GBR",
    brand: "mono-supply",
    prices: [175_000, 330_000, 410_000],
    stock: [45, 30, 18],
    lubed: false,
    pins: "5 pin",
    blurb: "Tactile 55g, khấc nhẹ. Hợp gõ văn bản cả ngày.",
    publishedDaysAgo: 190,
  }),
  switchProduct({
    code: "SW-GMY",
    slug: "switch-gateron-milky-yellow",
    sw: "GMY",
    brand: "kitsune-works",
    prices: [165_000, 310_000, 390_000],
    stock: [40, 0, 12],
    lubed: false,
    pins: "5 pin",
    blurb: "Linear 50g vỏ sữa, tiếng gõ trầm. Gói 70 con đang tạm hết.",
    publishedDaysAgo: 100,
  }),
  switchProduct({
    code: "SW-KBW",
    slug: "switch-kailh-box-white",
    sw: "KBW",
    brand: "mono-supply",
    prices: [210_000, 390_000, 490_000],
    stock: [35, 22, 10],
    lubed: false,
    pins: "3 pin",
    blurb: "Clicky 50g, click gọn. Stem hộp chống bụi và chống nước nhẹ.",
    publishedDaysAgo: 160,
  }),
  switchProduct({
    code: "SW-KBJ",
    slug: "switch-kailh-box-jade",
    sw: "KBJ",
    brand: "mono-supply",
    prices: [230_000, 430_000, 540_000],
    stock: [20, 12, 4],
    lubed: false,
    pins: "3 pin",
    blurb: "Clicky 60g, click dày và to. Cho người thích gõ mạnh tay.",
    publishedDaysAgo: 70,
  }),
  switchProduct({
    code: "SW-KSS",
    slug: "switch-kailh-silver-speed",
    sw: "KSS",
    brand: "mono-supply",
    prices: [195_000, 370_000, 460_000],
    stock: [30, 18, 9],
    lubed: false,
    pins: "3 pin",
    blurb: "Linear 40g, kích hoạt ở 1.1mm. Nhạy, hợp chơi game.",
    publishedDaysAgo: 25,
  }),
];

// ---------------------------------------------------------------------------
// Keycaps

type KeycapInput = {
  code: string;
  slug: string;
  title: string;
  brand: BrandKey;
  material: "PBT" | "ABS";
  printing: string;
  profile: string;
  colors: KeycapColors;
  kits: Array<{
    key: string;
    label: string;
    keys: number;
    price: number;
    stock: number;
  }>;
  blurb: string;
  notes: string;
  publishedDaysAgo: number;
};

function keycapProduct(input: KeycapInput): ProductDef {
  const name = `Keycap ${input.title}`;
  return {
    slug: input.slug,
    name,
    kind: "keycap",
    brand: input.brand,
    category: "keycap",
    status: "active",
    shortDescription: input.blurb,
    description: [
      input.notes,
      `**Tương thích:** switch chân MX (Gateron, Kailh, Cherry MX và tương đương), layout ANSI. Bộ Base đủ cho 60% tới full-size; bộ mở rộng thêm phím cho layout 65%, 75% và 98.`,
    ].join("\n\n"),
    specs: [
      { group: "Keycap", label: "Chất liệu", value: input.material },
      { group: "Keycap", label: "Kiểu in", value: input.printing },
      { group: "Keycap", label: "Profile", value: input.profile },
      {
        group: "Keycap",
        label: "Số phím",
        value: input.kits.map((k) => `${k.label}: ${k.keys}`).join("; "),
      },
      { group: "Keycap", label: "Tương thích", value: "Chân MX, ANSI" },
    ],
    attributes: [["material", input.material]],
    publishedDaysAgo: input.publishedDaysAgo,
    images: [
      {
        file: `${input.slug}.svg`,
        alt: `${name}, vài hàng phím mẫu`,
        svg: keycapSetSvg(name, input.colors),
      },
      {
        file: `${input.slug}-detail.svg`,
        alt: `${name}, cận cảnh profile một phím`,
        svg: keycapDetailSvg(`${name} (cận cảnh)`, input.colors),
      },
    ],
    variants: input.kits.map((kit) => ({
      sku: `${input.code}-${kit.key}`,
      name: `${kit.label} (${kit.keys} phím)`,
      options: { Bộ: kit.label },
      price: kit.price,
      targetStock: kit.stock,
      weightG: Math.round(kit.keys * 3.2 + 120),
      imageIndex: 0,
    })),
  };
}

const KEYCAPS: ProductDef[] = [
  keycapProduct({
    code: "KC-GN",
    slug: "keycap-mono-supply-giay-nga",
    title: "Mono Supply Giấy Ngà",
    brand: "mono-supply",
    material: "PBT",
    printing: "Dye-sub",
    profile: "Cherry",
    colors: {
      base: "#F3EEDF",
      mod: "#B9B2A0",
      accent: "#FF5A1F",
      legend: "#2A2A2A",
      modLegend: "#2A2A2A",
    },
    kits: [
      { key: "BASE", label: "Base", keys: 129, price: 690_000, stock: 22 },
      {
        key: "PLUS",
        label: "Base + mở rộng",
        keys: 172,
        price: 890_000,
        stock: 10,
      },
    ],
    blurb:
      "PBT dày 1,5mm màu giấy ngà, chữ in dye-sub không mòn. Profile Cherry thấp, gõ đỡ mỏi.",
    notes:
      "Bộ keycap màu giấy ngà phối phím chức năng xám ấm và Esc cam. PBT dày nên tiếng gõ đục, không bóng bề mặt sau thời gian dùng.",
    publishedDaysAgo: 150,
  }),
  keycapProduct({
    code: "KC-HH",
    slug: "keycap-kitsune-works-hoang-hon",
    title: "Kitsune Works Hoàng Hôn",
    brand: "kitsune-works",
    material: "PBT",
    printing: "Double-shot",
    profile: "Cherry",
    colors: {
      base: "#F1E4CC",
      mod: "#F08A5D",
      accent: "#C2362B",
      legend: "#3B2A1E",
      modLegend: "#FFFFFF",
    },
    kits: [
      { key: "BASE", label: "Base", keys: 129, price: 1_190_000, stock: 9 },
      {
        key: "PLUS",
        label: "Base + mở rộng",
        keys: 172,
        price: 1_490_000,
        stock: 0,
      },
    ],
    blurb:
      "PBT double-shot phối kem và cam đất. Bộ mở rộng đang hết, bộ Base còn hàng.",
    notes:
      "Hoàng Hôn là bộ keycap tự thiết kế của Kitsune Works, ép double-shot nên chữ là nhựa thật, không phai.",
    publishedDaysAgo: 50,
  }),
  keycapProduct({
    code: "KC-BC",
    slug: "keycap-nordkey-bac-cuc",
    title: "Nordkey Bắc Cực",
    brand: "nordkey",
    material: "ABS",
    printing: "Double-shot",
    profile: "OEM",
    colors: {
      base: "#F7F7F5",
      mod: "#C9CDD2",
      accent: "#4A6A8A",
      legend: "#20242A",
      modLegend: "#20242A",
    },
    kits: [
      { key: "BASE", label: "Base", keys: 129, price: 990_000, stock: 14 },
      {
        key: "PLUS",
        label: "Base + mở rộng",
        keys: 172,
        price: 1_290_000,
        stock: 6,
      },
    ],
    blurb:
      "ABS double-shot trắng và xám lạnh, bề mặt mịn. Profile OEM cao hơn Cherry một chút.",
    notes:
      "Bắc Cực dùng nhựa ABS dày 1,4mm, mặt phím nhám nhẹ. ABS sẽ bóng dần sau vài năm, đổi lại màu sắc tươi và chữ rất sắc.",
    publishedDaysAgo: 110,
  }),
  keycapProduct({
    code: "KC-TC",
    slug: "keycap-ferrum-labs-than-chi",
    title: "Ferrum Labs Than Chì",
    brand: "ferrum-labs",
    material: "PBT",
    printing: "Double-shot",
    profile: "Cherry",
    colors: {
      base: "#3A3A3F",
      mod: "#26262A",
      accent: "#FF5A1F",
      legend: "#E6E3DA",
      modLegend: "#FF8A5C",
    },
    kits: [
      { key: "BASE", label: "Base", keys: 129, price: 1_390_000, stock: 8 },
      {
        key: "PLUS",
        label: "Base + mở rộng",
        keys: 172,
        price: 1_600_000,
        stock: 5,
      },
    ],
    blurb:
      "PBT double-shot màu than chì, chữ trắng ngà, phím chức năng chữ cam.",
    notes:
      "Than Chì đi kèm các bàn phím Ferrum Labs màu đen và xám. Phím space 6,25u và 7u đều có trong bộ Base.",
    publishedDaysAgo: 35,
  }),
  keycapProduct({
    code: "KC-BCO",
    slug: "keycap-mono-supply-ban-co",
    title: "Mono Supply Bàn Cờ",
    brand: "mono-supply",
    material: "ABS",
    printing: "Double-shot",
    profile: "OEM",
    colors: {
      base: "#F5F5F0",
      mod: "#1E1E22",
      accent: "#1E1E22",
      legend: "#1E1E22",
      modLegend: "#F5F5F0",
    },
    kits: [
      { key: "BASE", label: "Base", keys: 129, price: 450_000, stock: 30 },
    ],
    blurb: "ABS đen trắng giá mềm, đủ phím cho 60% tới full-size.",
    notes:
      "Bộ đen trắng cơ bản để thay keycap đi kèm bàn phím. ABS double-shot, chữ không mòn.",
    publishedDaysAgo: 200,
  }),
];

// ---------------------------------------------------------------------------
// Wrist rests

type WristRestInput = {
  code: string;
  slug: string;
  title: string;
  brand: BrandKey;
  material: string;
  finish: WristRestFinish;
  color: string;
  sizes: Array<{
    key: string;
    label: string;
    length: string;
    price: number;
    stock: number;
    weightG: number;
  }>;
  height: string;
  blurb: string;
  notes: string;
  publishedDaysAgo: number;
};

function wristRest(input: WristRestInput): ProductDef {
  const name = `Kê tay ${input.title}`;
  return {
    slug: input.slug,
    name,
    kind: "wrist-rest",
    brand: input.brand,
    category: "ke-tay",
    status: "active",
    shortDescription: input.blurb,
    description: [
      input.notes,
      "Đáy dán cao su chống trượt. Chọn size theo chiều dài bàn phím, kê tay nên ngắn hơn hoặc bằng bàn phím.",
    ].join("\n\n"),
    specs: [
      { group: "Kê tay", label: "Chất liệu", value: input.material },
      { group: "Kê tay", label: "Chiều cao", value: input.height },
      {
        group: "Kê tay",
        label: "Chiều dài",
        value: input.sizes.map((s) => `${s.label}: ${s.length}`).join("; "),
      },
      { group: "Kê tay", label: "Đáy", value: "Cao su chống trượt" },
    ],
    attributes: [],
    publishedDaysAgo: input.publishedDaysAgo,
    images: [
      {
        file: `${input.slug}.svg`,
        alt: `${name}, nhìn nghiêng từ trên`,
        svg: wristRestSvg(name, input.color, input.finish),
      },
      {
        file: `${input.slug}-side.svg`,
        alt: `${name}, mặt cắt ngang`,
        svg: wristRestSideSvg(`${name} (mặt cắt)`, input.color),
      },
    ],
    variants: input.sizes.map((size) => ({
      sku: `${input.code}-${size.key}`,
      name: size.label,
      options: { "Kích thước": size.label },
      price: size.price,
      targetStock: size.stock,
      weightG: size.weightG,
      imageIndex: 0,
    })),
  };
}

const WRIST_RESTS: ProductDef[] = [
  wristRest({
    code: "WR-WN",
    slug: "ke-tay-go-oc-cho-slate-co",
    title: "gỗ óc chó Slate & Co.",
    brand: "slate-co",
    material: "Gỗ óc chó, phủ dầu",
    finish: "wood",
    color: "#6B4A33",
    height: "18 mm",
    sizes: [
      {
        key: "TKL",
        label: "TKL (36 cm)",
        length: "360 mm",
        price: 450_000,
        stock: 16,
        weightG: 560,
      },
      {
        key: "FULL",
        label: "Full (44 cm)",
        length: "440 mm",
        price: 520_000,
        stock: 9,
        weightG: 680,
      },
    ],
    blurb:
      "Gỗ óc chó nguyên tấm, phủ dầu, cao 18mm. Mát tay, không bám mồ hôi.",
    notes:
      "Mỗi tấm vân gỗ một khác. Mặt trên bo tròn cạnh trước để cổ tay không bị cấn.",
    publishedDaysAgo: 140,
  }),
  wristRest({
    code: "WR-RS",
    slug: "ke-tay-resin-kitsune-works",
    title: "resin Kitsune Works",
    brand: "kitsune-works",
    material: "Resin đổ khuôn",
    finish: "resin",
    color: "#E8A27C",
    height: "20 mm",
    sizes: [
      {
        key: "S65",
        label: "60–65% (30 cm)",
        length: "300 mm",
        price: 590_000,
        stock: 7,
        weightG: 520,
      },
      {
        key: "S75",
        label: "75% (33 cm)",
        length: "330 mm",
        price: 650_000,
        stock: 2,
        weightG: 580,
      },
    ],
    blurb: "Resin đổ tay màu cam đào, hạt nhũ. Mỗi chiếc có vân riêng.",
    notes:
      "Kitsune Works đổ từng mẻ nhỏ nên màu giữa các chiếc lệch nhẹ. Bề mặt đánh bóng, lau bằng khăn ẩm.",
    publishedDaysAgo: 30,
  }),
  wristRest({
    code: "WR-LT",
    slug: "ke-tay-da-pebble-audio",
    title: "da Pebble Audio",
    brand: "pebble-audio",
    material: "Da PU, lõi mút nhớ",
    finish: "leather",
    color: "#2F2F33",
    height: "15 mm",
    sizes: [
      {
        key: "TKL",
        label: "TKL (36 cm)",
        length: "360 mm",
        price: 250_000,
        stock: 28,
        weightG: 220,
      },
      {
        key: "FULL",
        label: "Full (44 cm)",
        length: "440 mm",
        price: 290_000,
        stock: 19,
        weightG: 260,
      },
    ],
    blurb: "Da PU bọc mút nhớ, mềm, nhẹ. Giá dễ chịu nhất trong nhóm kê tay.",
    notes:
      "Kê tay mềm cho người gõ lâu. Viền may chỉ nổi, lau sạch được bằng khăn ẩm.",
    publishedDaysAgo: 120,
  }),
];

// ---------------------------------------------------------------------------
// Mouse pads

const PAD_SIZES = {
  S: { label: "S", dims: "250 × 210 × 3 mm", weightG: 180 },
  M: { label: "M", dims: "360 × 300 × 3 mm", weightG: 300 },
  L: { label: "L", dims: "450 × 400 × 4 mm", weightG: 480 },
  XL: { label: "XL", dims: "900 × 400 × 4 mm", weightG: 900 },
} as const;

type PadSize = keyof typeof PAD_SIZES;

type MousePadInput = {
  code: string;
  slug: string;
  title: string;
  brand: BrandKey;
  surface: string;
  color: string;
  pattern: PadPattern;
  sizes: Array<{ size: PadSize; price: number; stock: number }>;
  blurb: string;
  notes: string;
  publishedDaysAgo: number;
};

function mousePad(input: MousePadInput): ProductDef {
  const name = `Lót chuột ${input.title}`;
  return {
    slug: input.slug,
    name,
    kind: "mouse-pad",
    brand: input.brand,
    category: "lot-chuot",
    status: "active",
    shortDescription: input.blurb,
    description: [
      input.notes,
      "Size XL trải được cả bàn phím full-size và chuột. Giặt tay nước lạnh, phơi phẳng.",
    ].join("\n\n"),
    specs: [
      { group: "Lót chuột", label: "Bề mặt", value: input.surface },
      {
        group: "Lót chuột",
        label: "Đế",
        value: "Cao su tự nhiên, chống trượt",
      },
      { group: "Lót chuột", label: "Viền", value: "May chỉ chống sờn" },
      ...input.sizes.map((s) => ({
        group: "Kích thước",
        label: `Size ${s.size}`,
        value: PAD_SIZES[s.size].dims,
      })),
    ],
    attributes: input.sizes.map((s): [string, string] => ["size", s.size]),
    publishedDaysAgo: input.publishedDaysAgo,
    images: [
      {
        file: `${input.slug}.svg`,
        alt: `${name}, nhìn từ trên`,
        svg: mousePadSvg(name, input.color, input.pattern),
      },
      {
        file: `${input.slug}-detail.svg`,
        alt: `${name}, cận cảnh viền may`,
        svg: mousePadDetailSvg(
          `${name} (cận cảnh)`,
          input.color,
          input.pattern,
        ),
      },
    ],
    variants: input.sizes.map((s) => ({
      sku: `${input.code}-${s.size}`,
      name: `Size ${s.size}`,
      options: { "Kích thước": s.size },
      price: s.price,
      targetStock: s.stock,
      weightG: PAD_SIZES[s.size].weightG,
      imageIndex: 0,
    })),
  };
}

const MOUSE_PADS: ProductDef[] = [
  mousePad({
    code: "MP-GRID",
    slug: "lot-chuot-mono-supply-luoi",
    title: "Mono Supply Lưới",
    brand: "mono-supply",
    surface: "Vải dệt mịn, cân bằng giữa tốc độ và kiểm soát",
    color: "#E9E5DA",
    pattern: "grid",
    sizes: [
      { size: "S", price: 150_000, stock: 40 },
      { size: "M", price: 220_000, stock: 35 },
      { size: "L", price: 320_000, stock: 20 },
      { size: "XL", price: 450_000, stock: 12 },
    ],
    blurb:
      "Vải dệt mịn in lưới 1cm, có thể dùng làm thước đo nhanh. Bốn size từ S tới XL.",
    notes:
      "Lưới in mờ trên nền giấy ngà, căn đúng 1cm. Bề mặt vải dệt chặt, chuột lướt đều.",
    publishedDaysAgo: 180,
  }),
  mousePad({
    code: "MP-TOPO",
    slug: "lot-chuot-pebble-audio-duong-dong-muc",
    title: "Pebble Audio Đường Đồng Mức",
    brand: "pebble-audio",
    surface: "Vải dệt, thiên về kiểm soát",
    color: "#3B4A3F",
    pattern: "topo",
    sizes: [
      { size: "M", price: 250_000, stock: 18 },
      { size: "L", price: 350_000, stock: 0 },
      { size: "XL", price: 490_000, stock: 9 },
    ],
    blurb: "Hoạ tiết đường đồng mức trên nền xanh rêu. Size L đang hết hàng.",
    notes:
      "Bề mặt dệt hơi nhám để dừng chuột chính xác. Đế cao su dày 4mm ở size L và XL.",
    publishedDaysAgo: 70,
  }),
  mousePad({
    code: "MP-WAVE",
    slug: "lot-chuot-kitsune-works-song",
    title: "Kitsune Works Sóng",
    brand: "kitsune-works",
    surface: "Vải dệt, thiên về tốc độ",
    color: "#F3EFE6",
    pattern: "wave",
    sizes: [
      { size: "S", price: 190_000, stock: 15 },
      { size: "M", price: 260_000, stock: 14 },
      { size: "L", price: 360_000, stock: 8 },
      { size: "XL", price: 550_000, stock: 5 },
    ],
    blurb: "Hoạ tiết sóng in lụa, bề mặt nhanh. Phối hợp với keycap Hoàng Hôn.",
    notes:
      "Sóng in lụa màu cam đất trên nền kem. Bề mặt trơn hơn, hợp người kéo chuột dài.",
    publishedDaysAgo: 48,
  }),
  mousePad({
    code: "MP-FELT",
    slug: "lot-chuot-nordkey-ni",
    title: "Nordkey Nỉ",
    brand: "nordkey",
    surface: "Nỉ len ép 4mm",
    color: "#5A5D63",
    pattern: "felt",
    sizes: [
      { size: "M", price: 290_000, stock: 12 },
      { size: "L", price: 390_000, stock: 10 },
      { size: "XL", price: 520_000, stock: 6 },
    ],
    blurb: "Nỉ len ép xám, êm tay, giảm tiếng gõ phím khi đặt dưới bàn phím.",
    notes:
      "Tấm nỉ dày 4mm, mặt dưới phủ cao su mỏng. Đặt dưới bàn phím giúp tiếng gõ trầm hơn.",
    publishedDaysAgo: 16,
  }),
];

// ---------------------------------------------------------------------------
// Cables and tools

const CABLE_COLORS: Array<{
  key: string;
  name: string;
  hex: string;
  stock: number;
}> = [
  { key: "BK", name: "Đen", hex: "#26262A", stock: 25 },
  { key: "OR", name: "Cam", hex: "#FF5A1F", stock: 14 },
  { key: "WH", name: "Trắng", hex: "#E9E5DA", stock: 0 },
];

const ACCESSORIES: ProductDef[] = [
  {
    slug: "cap-xoan-usb-c-mono-supply",
    name: "Cáp xoắn USB-C Mono Supply",
    kind: "accessory",
    brand: "mono-supply",
    category: "cap-phu-kien",
    status: "active",
    shortDescription:
      "Cáp xoắn bọc dù, đầu aviator tháo rời, USB-C sang USB-A. Dài 1,5m kể cả đoạn xoắn.",
    description: [
      "Đoạn xoắn 20cm gần bàn phím, đầu nối aviator 5 chân để tháo nhanh khi mang đi. Lõi đồng, sạc và truyền dữ liệu USB 2.0.",
      "Màu Trắng đang hết hàng, có thể đăng ký báo khi có hàng.",
    ].join("\n\n"),
    specs: [
      { group: "Cáp", label: "Chiều dài", value: "1,5 m (đoạn xoắn 20 cm)" },
      {
        group: "Cáp",
        label: "Đầu cắm",
        value: "USB-C sang USB-A, đầu aviator ở giữa",
      },
      { group: "Cáp", label: "Vỏ", value: "Bọc dù hai lớp" },
    ],
    attributes: [],
    publishedDaysAgo: 150,
    images: CABLE_COLORS.map((c) => ({
      file: `cap-xoan-usb-c-mono-supply-${c.key.toLowerCase()}.svg`,
      alt: `Cáp xoắn USB-C Mono Supply màu ${c.name.toLowerCase()}`,
      svg: coiledCableSvg(`Cáp xoắn USB-C Mono Supply (${c.name})`, c.hex),
    })),
    variants: CABLE_COLORS.map((c, i) => ({
      sku: `CB-COIL-${c.key}`,
      name: c.name,
      options: { Màu: c.name },
      price: 290_000,
      targetStock: c.stock,
      weightG: 110,
      imageIndex: i,
    })),
  },
  {
    slug: "bo-nho-keycap-switch-mono-supply",
    name: "Bộ nhổ keycap và switch Mono Supply",
    kind: "accessory",
    brand: "mono-supply",
    category: "cap-phu-kien",
    status: "active",
    shortDescription:
      "Một dụng cụ nhổ keycap dây thép và một kẹp nhổ switch. Đủ để thay switch bàn phím hot-swap.",
    description:
      "Đầu dây thép bọc nhựa không làm xước cạnh keycap. Kẹp nhổ switch có răng khớp với lẫy của switch chân MX.",
    specs: [
      { group: "Dụng cụ", label: "Gồm", value: "1 nhổ keycap, 1 nhổ switch" },
      {
        group: "Dụng cụ",
        label: "Chất liệu",
        value: "Thép không gỉ, tay cầm nhựa",
      },
    ],
    attributes: [],
    publishedDaysAgo: 200,
    images: [
      {
        file: "bo-nho-keycap-switch-mono-supply.svg",
        alt: "Bộ nhổ keycap và switch",
        svg: pullerSvg("Bộ nhổ keycap và switch Mono Supply"),
      },
    ],
    variants: [
      {
        sku: "TL-PULL",
        name: "Mặc định",
        options: { Loại: "Bộ 2 món" },
        price: 150_000,
        targetStock: 50,
        weightG: 80,
        imageIndex: 0,
      },
    ],
  },
  {
    slug: "bo-lube-switch-kitsune-works",
    name: "Bộ lube switch Kitsune Works",
    kind: "accessory",
    brand: "kitsune-works",
    category: "cap-phu-kien",
    status: "active",
    shortDescription:
      "Lọ mỡ 5g, cọ đầu dẹt và bàn mở switch 20 ô. Đủ lube khoảng 150 switch.",
    description:
      "Mỡ gốc PTFE độ nhớt vừa, hợp switch linear. Bàn mở switch giữ 20 con một lượt để lube nhanh.",
    specs: [
      {
        group: "Bộ lube",
        label: "Gồm",
        value: "Mỡ 5g, cọ, bàn mở switch 20 ô",
      },
      { group: "Bộ lube", label: "Đủ cho", value: "Khoảng 150 switch" },
    ],
    attributes: [],
    publishedDaysAgo: 28,
    images: [
      {
        file: "bo-lube-switch-kitsune-works.svg",
        alt: "Bộ lube switch: lọ mỡ và cọ",
        svg: lubeKitSvg("Bộ lube switch Kitsune Works"),
      },
    ],
    variants: [
      {
        sku: "TL-LUBE",
        name: "Mặc định",
        options: { Loại: "Bộ đầy đủ" },
        price: 320_000,
        targetStock: 3,
        weightG: 150,
        imageIndex: 0,
      },
    ],
  },
];

/** Every seeded product, in display order. */
export const PRODUCTS: ProductDef[] = [
  ...KEYBOARDS,
  ...SWITCH_PRODUCTS,
  ...KEYCAPS,
  ...WRIST_RESTS,
  ...MOUSE_PADS,
  ...ACCESSORIES,
];
