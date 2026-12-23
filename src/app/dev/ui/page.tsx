import { ArrowRight, Heart, Plus, ShoppingBag } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { KeycapRow } from "@/components/shop/keycap-row";
import { Logo } from "@/components/shop/logo";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClasses } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Fieldset } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { PriceTag } from "@/components/ui/price-tag";
import { Radio } from "@/components/ui/radio";
import { Rating } from "@/components/ui/rating";
import { RatingInput } from "@/components/ui/rating-input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { formatVnd } from "@/lib/domain/money";
import { PROVINCES_FOR_SELECT } from "@/lib/geo/provinces";

import {
  DialogDemo,
  DrawerDemo,
  QuantityDemo,
  SubmitDemo,
  TabsDemo,
  ToastDemo,
} from "./demos";

export const metadata: Metadata = {
  title: "Bộ giao diện",
};

const SECTIONS = [
  ["colors", "Màu"],
  ["type", "Chữ"],
  ["buttons", "Button"],
  ["forms", "Form"],
  ["quantity", "QuantityInput"],
  ["badges", "Badge"],
  ["prices", "PriceTag · Rating"],
  ["tabs", "Tabs"],
  ["tables", "Table"],
  ["pagination", "Pagination"],
  ["loading", "Skeleton · EmptyState"],
  ["overlays", "Dialog · Drawer · Toast"],
] as const;

const TOKENS = [
  ["paper", "bg-paper", "Nền"],
  ["paper-2", "bg-paper-2", "Nền phụ, hàng xen kẽ"],
  ["ink", "bg-ink", "Chữ chính"],
  ["ink-2", "bg-ink-2", "Chữ phụ"],
  ["rule", "bg-rule", "Đường kẻ"],
  ["rule-strong", "bg-rule-strong", "Viền ô nhập (≥ 3:1)"],
  ["signal", "bg-signal", "Màu nhấn, CTA"],
  ["signal-text", "bg-signal-text", "Chữ giá sale (≥ 4.5:1)"],
  ["ok", "bg-ok", "Thành công"],
  ["warn", "bg-warn", "Cảnh báo"],
  ["danger", "bg-danger", "Lỗi, xóa"],
] as const;

const ORDERS = [
  {
    code: "KH261219-7XQ4M",
    status: "Chờ xác nhận",
    tone: "warn",
    total: 2_450_000,
  },
  {
    code: "KH261218-K3PZD",
    status: "Đang giao",
    tone: "neutral",
    total: 890_000,
  },
  { code: "KH261215-9WRTE", status: "Đã giao", tone: "ok", total: 4_120_000 },
  { code: "KH261210-HC5NA", status: "Đã hủy", tone: "danger", total: 350_000 },
] as const;

function Section({
  id,
  title,
  note,
  children,
}: {
  id: string;
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="scroll-mt-4 border-b border-rule py-10"
    >
      <div className="mb-6 flex flex-col gap-1">
        <p className="eyebrow text-ink-2">Thành phần</p>
        <h2 id={`${id}-title`} className="text-2xl">
          {title}
        </h2>
        {note ? <p className="max-w-2xl text-sm text-ink-2">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Demo({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="eyebrow text-ink-2">{label}</p>
      {children}
    </div>
  );
}

export default function DevUiPage() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-ink">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-6">
          <div className="flex items-center gap-3">
            <Logo />
            <Badge tone="warn">Chỉ dev</Badge>
          </div>
          <ThemeSwitcher />
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 lg:px-6">
        <div className="border-b border-rule py-10">
          <p className="eyebrow text-ink-2">/dev/ui · PLAN mục 10</p>
          <h1 className="mt-2 text-4xl sm:text-5xl">Bộ giao diện KeyHaus</h1>
          <p className="mt-3 max-w-2xl text-base leading-7 text-ink-2">
            Mọi thành phần trong{" "}
            <code className="font-mono text-sm">src/components/ui</code>, ở
            trạng thái thật. Đổi giao diện sáng/tối ở góc trên, thu hẹp cửa sổ
            về 375px, bấm Tab để xem viền focus.
          </p>
          <nav aria-label="Mục lục" className="mt-6">
            <ul className="flex flex-wrap gap-2">
              {SECTIONS.map(([id, label]) => (
                <li key={id}>
                  <a
                    href={`#${id}`}
                    className={buttonClasses({
                      variant: "secondary",
                      size: "sm",
                    })}
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <Section
          id="colors"
          title="Màu"
          note="Một màu nhấn duy nhất. Các token *-text là bản đậm hơn để làm chữ đạt tương phản 4.5:1."
        >
          <ul className="grid grid-cols-2 border-t border-l border-rule sm:grid-cols-3 lg:grid-cols-4">
            {TOKENS.map(([name, swatch, usage]) => (
              <li
                key={name}
                className="flex flex-col border-r border-b border-rule"
              >
                <span
                  aria-hidden
                  className={`h-16 border-b border-rule ${swatch}`}
                />
                <span className="flex flex-col gap-0.5 p-3">
                  <span className="font-mono text-xs font-semibold">
                    --{name}
                  </span>
                  <span className="text-xs text-ink-2">{usage}</span>
                </span>
              </li>
            ))}
          </ul>
        </Section>

        <Section
          id="type"
          title="Chữ"
          note="Be Vietnam Pro cho chữ, JetBrains Mono cho giá, SKU, thông số."
        >
          <div className="flex flex-col gap-5">
            <p className="eyebrow text-ink-2">Eyebrow · nhãn nhỏ viết hoa</p>
            <p className="text-5xl leading-none font-bold tracking-tight">
              Bàn phím 75%
            </p>
            <p className="text-3xl font-bold tracking-tight">
              Ferrum Labs F75 Pro
            </p>
            <p className="text-xl font-semibold">
              Switch Gateron Yellow, êm, lực nhấn 50g
            </p>
            <p className="max-w-2xl text-base leading-7">
              Tiếng Việt đủ dấu: Đắk Lắk, Thừa Thiên Huế, Quảng Ngãi, kê tay gỗ
              óc chó, lót chuột viền may. Ầ ẩ ẫ ấ ậ ằ ẳ ẵ ắ ặ ề ể ễ ế ệ ồ ổ ỗ ố
              ộ ờ ở ỡ ớ ợ ừ ử ữ ứ ự.
            </p>
            <p className="text-sm text-ink-2">
              Chữ phụ: Còn 3 chiếc · Giao trong 2–4 ngày
            </p>
            <p className="font-mono text-sm">
              SKU FL-F75P-GY-WH · {formatVnd(2_450_000)}
            </p>
            <KeycapRow text="esc" accentIndex={0} />
          </div>
        </Section>

        <Section
          id="buttons"
          title="Button"
          note="primary / secondary / ghost / danger; sm / md / lg / icon; loading; disabled."
        >
          <div className="flex flex-col gap-8">
            {(["primary", "secondary", "ghost", "danger"] as const).map(
              (variant) => (
                <Demo key={variant} label={variant}>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant={variant} size="sm">
                      Nhỏ
                    </Button>
                    <Button variant={variant}>Thêm vào giỏ</Button>
                    <Button variant={variant} size="lg">
                      Đặt hàng · {formatVnd(2_450_000)}
                    </Button>
                    <Button
                      variant={variant}
                      loading
                      loadingLabel="Đang đặt hàng"
                    >
                      Đang gửi
                    </Button>
                    <Button variant={variant} disabled>
                      Hết hàng
                    </Button>
                    <Button variant={variant} size="icon" aria-label="Thêm">
                      <Plus aria-hidden />
                    </Button>
                  </div>
                </Demo>
              ),
            )}
            <Demo label="Có icon · full width · link">
              <div className="flex flex-col gap-2 sm:max-w-sm">
                <Button
                  leadingIcon={<ShoppingBag aria-hidden />}
                  fullWidth
                  size="lg"
                >
                  Thêm vào giỏ
                </Button>
                <Button
                  variant="secondary"
                  leadingIcon={<Heart aria-hidden />}
                  fullWidth
                >
                  Lưu vào yêu thích
                </Button>
                <Link
                  href="/"
                  className={buttonClasses({
                    variant: "ghost",
                    className: "self-start",
                  })}
                >
                  Xem bàn phím bán chạy <ArrowRight aria-hidden />
                </Link>
              </div>
            </Demo>
          </div>
        </Section>

        <Section
          id="forms"
          title="Form"
          note="Label, gợi ý và lỗi được nối bằng aria-describedby; ô lỗi có aria-invalid."
        >
          <div className="grid gap-x-8 gap-y-6 md:grid-cols-2">
            <Field label="Họ và tên" required>
              <Input
                name="full_name"
                autoComplete="name"
                placeholder="Nguyễn Văn An"
              />
            </Field>
            <Field
              label="Email"
              hint="Dùng để đăng nhập và nhận email xác nhận đơn."
            >
              <Input
                name="email"
                type="email"
                autoComplete="email"
                placeholder="ban@vidu.vn"
              />
            </Field>
            <Field
              label="Số điện thoại"
              error="Số điện thoại gồm 10 chữ số, bắt đầu bằng 0."
              required
            >
              <Input
                name="phone"
                type="tel"
                defaultValue="09123"
                inputMode="tel"
              />
            </Field>
            <Field label="Mã đơn (không sửa được)">
              <Input
                name="code"
                defaultValue="KH261219-7XQ4M"
                disabled
                className="font-mono"
              />
            </Field>
            <Field label="Tỉnh/thành" required>
              <Select
                name="province_code"
                placeholder="Chọn tỉnh/thành"
                defaultValue=""
                options={PROVINCES_FOR_SELECT.map((p) => ({
                  value: p.code,
                  label: p.name,
                }))}
              />
            </Field>
            <Field label="Sắp xếp" error="Chọn một cách sắp xếp.">
              <Select
                name="sort"
                defaultValue="newest"
                options={[
                  { value: "newest", label: "Mới nhất" },
                  { value: "best", label: "Bán chạy" },
                  { value: "price_asc", label: "Giá tăng dần" },
                  { value: "price_desc", label: "Giá giảm dần" },
                ]}
              />
            </Field>
            <Field
              label="Ghi chú cho đơn"
              hint="Tối đa 500 ký tự."
              className="md:col-span-2"
            >
              <Textarea
                name="note"
                placeholder="Giao giờ hành chính, gọi trước khi giao."
                maxLength={500}
              />
            </Field>
            <Fieldset legend="Bộ lọc">
              <Checkbox
                name="in_stock"
                label="Chỉ hiện còn hàng"
                defaultChecked
              />
              <Checkbox
                name="hotswap"
                label="Hot-swap"
                description="24 sản phẩm"
              />
              <Checkbox name="wireless" label="Không dây (đã khóa)" disabled />
            </Fieldset>
            <Fieldset
              legend="Phương thức thanh toán"
              error="Chọn cách thanh toán để đặt hàng."
            >
              <Radio
                name="payment"
                value="cod"
                label="Thanh toán khi nhận hàng (COD)"
              />
              <Radio
                name="payment"
                value="vnpay"
                label="VNPay"
                description="Thẻ ATM, Visa, QR. Đơn giữ trong 15 phút."
              />
              <Radio
                name="payment"
                value="bank"
                label="Chuyển khoản (chưa hỗ trợ)"
                disabled
              />
            </Fieldset>
            <div className="md:col-span-2">
              <Demo label="SubmitButton + useFormStatus">
                <SubmitDemo />
              </Demo>
            </div>
          </div>
        </Section>

        <Section
          id="quantity"
          title="QuantityInput"
          note="Gõ số hoặc dùng −/+; mũi tên lên/xuống cũng được. Giới hạn do nơi gọi truyền vào."
        >
          <QuantityDemo />
        </Section>

        <Section id="badges" title="Badge">
          <div className="flex flex-wrap gap-2">
            <Badge>Mặc định</Badge>
            <Badge tone="solid">Mới</Badge>
            <Badge tone="signal">Flash sale</Badge>
            <Badge tone="ok">Đã giao</Badge>
            <Badge tone="warn">Còn 3 chiếc</Badge>
            <Badge tone="danger">Hết hàng</Badge>
          </div>
        </Section>

        <Section id="prices" title="PriceTag · Rating">
          <div className="grid gap-8 sm:grid-cols-2">
            <Demo label="Giá">
              <div className="flex flex-col gap-3">
                <PriceTag price={1_290_000} />
                <PriceTag price={1_590_000} compareAtPrice={1_990_000} />
                <PriceTag price={890_000} from />
                <PriceTag
                  price={2_450_000}
                  compareAtPrice={2_890_000}
                  size="lg"
                />
                <PriceTag
                  price={150_000}
                  size="sm"
                  compareAtPrice={180_000}
                  showPercent={false}
                />
              </div>
            </Demo>
            <Demo label="Đánh giá">
              <div className="flex flex-col gap-3">
                <Rating value={4.3} count={12} />
                <Rating value={5} count={3} size="md" showValue />
                <Rating value={2.5} showValue />
                <Rating value={0} count={0} />
                <RatingInput name="rating" defaultValue={4} />
              </div>
            </Demo>
          </div>
        </Section>

        <Section id="tabs" title="Tabs">
          <TabsDemo />
        </Section>

        <Section
          id="tables"
          title="Table"
          note="Đường kẻ 1px, hàng xen kẽ --paper-2, số canh phải bằng font mono. Màn hẹp thì cuộn ngang trong khung."
        >
          <div className="flex flex-col gap-8">
            <Table caption="Thông số · Ferrum Labs F75 Pro">
              <TableBody>
                {[
                  ["Layout", "75% (84 phím)"],
                  ["Mount", "Gasket"],
                  ["Kết nối", "Có dây, Bluetooth 5.1, 2.4GHz"],
                  ["Hot-swap", "Có, 5 pin"],
                  ["Trọng lượng", "1.900g"],
                ].map(([label, value]) => (
                  <TableRow key={label}>
                    <TableHeaderCell scope="row" className="w-40 normal-case">
                      {label}
                    </TableHeaderCell>
                    <TableCell className="font-mono">{value}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Table label="Đơn hàng gần đây">
              <TableHead>
                <TableRow>
                  <TableHeaderCell>Mã đơn</TableHeaderCell>
                  <TableHeaderCell>Trạng thái</TableHeaderCell>
                  <TableHeaderCell>Ngày đặt</TableHeaderCell>
                  <TableHeaderCell numeric>Tổng tiền</TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {ORDERS.map((order, index) => (
                  <TableRow key={order.code}>
                    <TableCell className="font-mono whitespace-nowrap">
                      {order.code}
                    </TableCell>
                    <TableCell>
                      <Badge tone={order.tone}>{order.status}</Badge>
                    </TableCell>
                    <TableCell className="font-mono whitespace-nowrap">
                      {`${19 - index * 3}/12/2026`}
                    </TableCell>
                    <TableCell numeric>{formatVnd(order.total)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Section>

        <Section
          id="pagination"
          title="Pagination"
          note="Link thật, giữ bộ lọc trên URL. Màn hẹp chỉ hiện Trang x/y."
        >
          <div className="flex flex-col items-start gap-4">
            <Pagination
              label="Phân trang (ví dụ 1)"
              pathname="/dev/ui"
              searchParams={{ brand: "nordkey" }}
              page={1}
              totalPages={3}
            />
            <Pagination
              label="Phân trang (ví dụ 2)"
              pathname="/dev/ui"
              searchParams={{ brand: "nordkey" }}
              page={5}
              totalPages={12}
            />
            <Pagination
              label="Phân trang (ví dụ 3)"
              pathname="/dev/ui"
              page={12}
              totalPages={12}
            />
          </div>
        </Section>

        <Section id="loading" title="Skeleton · EmptyState">
          <div className="grid gap-8 md:grid-cols-2">
            <Demo label="Skeleton thẻ sản phẩm">
              <div
                role="status"
                aria-busy="true"
                className="grid grid-cols-2 border-t border-l border-rule"
              >
                <span className="sr-only">Đang tải sản phẩm</span>
                {[0, 1].map((i) => (
                  <div
                    key={i}
                    className="flex flex-col gap-3 border-r border-b border-rule p-3"
                  >
                    <Skeleton className="aspect-[4/3] w-full" />
                    <Skeleton className="h-4 w-4/5" />
                    <Skeleton className="h-4 w-1/2" />
                  </div>
                ))}
              </div>
            </Demo>
            <Demo label="EmptyState">
              <EmptyState
                eyebrow="Giỏ hàng · 0 sản phẩm"
                title="Giỏ hàng đang trống"
                description="Chưa biết chọn gì thì bắt đầu từ những mẫu được mua nhiều nhất."
                action={
                  <Link href="/" className={buttonClasses()}>
                    Xem bàn phím bán chạy
                  </Link>
                }
              />
            </Demo>
          </div>
        </Section>

        <Section
          id="overlays"
          title="Dialog · Drawer · Toast"
          note="Dialog và Drawer dùng thẻ <dialog> gốc: giữ focus bên trong, Esc để đóng, trả focus về nút đã mở."
        >
          <div className="flex flex-col gap-6">
            <Demo label="Dialog">
              <DialogDemo />
            </Demo>
            <Demo label="Drawer">
              <DrawerDemo />
            </Demo>
            <Demo label="Toast">
              <ToastDemo />
            </Demo>
          </div>
        </Section>
      </main>
    </div>
  );
}
