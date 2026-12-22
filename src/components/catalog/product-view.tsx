"use client";

import { useSearchParams } from "next/navigation";
import {
  startTransition,
  Suspense,
  useId,
  useOptimistic,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PriceTag } from "@/components/ui/price-tag";
import { QuantityInput } from "@/components/ui/quantity-input";
import { useEarlyChoices } from "@/components/ui/use-early-choices";
import { cn } from "@/lib/cn";
import type { ProductDetailDTO, VariantDTO } from "@/lib/data/catalog-types";
import type { ProductViewer } from "@/lib/data/viewer";
import {
  flashUnitsLeft,
  resolveVariantPrice,
  type FlashOffer,
} from "@/lib/domain/pricing";
import { purchaseMode, stockLabel } from "@/lib/domain/stock";
import {
  optionGroups,
  optionStates,
  selectOption,
  variantFromSku,
} from "@/lib/domain/variant-options";

import { CompareToggle } from "./compare-toggle";
import { Countdown } from "./countdown";
import { ProductGallery } from "./product-gallery";
import { StockAlert } from "./stock-alert";
import { useSalePhase } from "./use-sale-phase";
import { WishlistButton } from "./wishlist-button";

type ViewProduct = Pick<
  ProductDetailDTO,
  "id" | "name" | "images" | "variants" | "asOf"
>;

type Props = {
  product: ViewProduct;
  viewer: Promise<ProductViewer>;
  /** Brand, name, rating: rendered on the server, placed above the price. */
  heading: ReactNode;
};

/**
 * Photos + buying column. The chosen variant lives on the URL (`?v=SKU`), so
 * a link opens on the same variant. The default variant is in the static
 * HTML; the URL is read inside <Suspense> (PLAN 2.2).
 */
export function ProductView(props: Props) {
  return (
    <Suspense
      fallback={<Layout {...props} sku={null} onSelect={selectOnUrl} />}
    >
      <FromUrl {...props} />
    </Suspense>
  );
}

function FromUrl(props: Props) {
  const [sku, setSku] = useOptimistic(useSearchParams().get("v"));
  // The URL reaches React a moment later; the buttons must not wait for it.
  const onSelect = (next: string) =>
    startTransition(() => {
      setSku(next);
      selectOnUrl(next);
    });
  return <Layout {...props} sku={sku} onSelect={onSelect} />;
}

function selectOnUrl(sku: string): void {
  const url = new URL(window.location.href);
  url.searchParams.set("v", sku);
  // Next.js keeps useSearchParams in step with replaceState, no request.
  window.history.replaceState(null, "", url);
}

function Layout({
  product,
  viewer,
  heading,
  sku,
  onSelect,
}: Props & { sku: string | null; onSelect: (sku: string) => void }) {
  const variant = variantFromSku(product.variants, sku);
  // A photo picked by hand holds until another variant is chosen.
  const [picked, setPicked] = useState<{ sku: string; index: number } | null>(
    null,
  );
  if (!variant) return null;
  const imageIndex =
    picked?.sku === variant.sku ? picked.index : (variant.imageIndex ?? 0);

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-12">
      <ProductGallery
        images={product.images}
        index={imageIndex}
        onIndexChange={(index) => setPicked({ sku: variant.sku, index })}
        productName={product.name}
      />
      <div className="flex min-w-0 flex-col gap-6">
        {heading}
        <BuyBox
          product={product}
          variant={variant}
          viewer={viewer}
          onSelect={onSelect}
        />
      </div>
    </div>
  );
}

function BuyBox({
  product,
  variant,
  viewer,
  onSelect,
}: {
  product: ViewProduct;
  variant: VariantDTO;
  viewer: Promise<ProductViewer>;
  onSelect: (sku: string) => void;
}) {
  const [quantity, setQuantity] = useState(1);
  const noteId = useId();
  const groups = optionGroups(product.variants);
  const mode = purchaseMode(variant.stock);

  const choose = (groupName: string, value: string) => {
    const next = selectOption(
      product.variants,
      groups,
      variant,
      groupName,
      value,
    );
    if (next) onSelect(next.sku);
  };

  return (
    <>
      <div className="flex flex-col gap-3 border-y border-rule py-5">
        {variant.offer ? (
          <OfferPrice
            variant={variant}
            offer={variant.offer}
            asOf={product.asOf}
          />
        ) : (
          <VariantPrice {...resolveVariantPrice(variant, null, product.asOf)} />
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <StockBadge variant={variant} />
          <span className="font-mono text-xs text-ink-2">
            <span className="sr-only">Mã sản phẩm </span>
            {variant.sku}
          </span>
        </div>
      </div>

      {product.variants.length > 1
        ? optionStates(product.variants, groups, variant).map((group) => (
            <OptionPicker
              key={group.name}
              group={group}
              onChoose={(value) => choose(group.name, value)}
            />
          ))
        : null}

      {mode === "notify" ? (
        <div className="flex flex-col gap-2">
          <StockAlert
            key={variant.id}
            variantId={variant.id}
            variantName={variant.name}
            productName={product.name}
            viewer={viewer}
          />
          <p className="text-sm leading-6 text-ink-2">
            Biến thể này đang hết hàng. Để lại email, có hàng KeyHaus báo ngay.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <span aria-hidden className="text-sm font-medium">
              Số lượng
            </span>
            <QuantityInput
              key={variant.id}
              value={quantity}
              onChange={setQuantity}
              max={variant.stock.maxQuantity}
              label="Số lượng"
            />
          </div>
          {/* TODO(phase-5): call the add-to-cart action with variant.id and
              quantity, then enable both buttons (PLAN 6.8). Until the cart
              exists they are off and say why. */}
          <div className="grid gap-2 sm:grid-cols-2">
            <Button size="lg" disabled aria-describedby={noteId}>
              Thêm vào giỏ
            </Button>
            <Button
              size="lg"
              variant="secondary"
              disabled
              aria-describedby={noteId}
            >
              Mua ngay
            </Button>
          </div>
          <p id={noteId} className="text-sm leading-6 text-ink-2">
            Giỏ hàng chưa mở nên hiện chưa đặt mua được trên trang này.
          </p>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <WishlistButton productId={product.id} viewer={viewer} />
        <CompareToggle
          productId={product.id}
          productName={product.name}
          size="md"
          variant="secondary"
        />
      </div>
    </>
  );
}

function VariantPrice({
  unitPrice,
  originalPrice,
}: {
  unitPrice: number;
  originalPrice: number | null;
}) {
  return (
    <PriceTag price={unitPrice} compareAtPrice={originalPrice} size="lg" />
  );
}

/** Price of a variant that is, or is about to be, in a flash sale. */
function OfferPrice({
  variant,
  offer,
  asOf,
}: {
  variant: VariantDTO;
  offer: FlashOffer;
  asOf: number;
}) {
  const phase = useSalePhase(offer.startsAt, offer.endsAt, asOf);
  if (phase === "ended") {
    return <VariantPrice {...resolveVariantPrice(variant, null, asOf)} />;
  }
  if (phase === "upcoming") {
    return (
      <>
        <VariantPrice {...resolveVariantPrice(variant, null, asOf)} />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <Badge>Sắp flash sale</Badge>
          <PriceTag price={offer.salePrice} size="sm" />
          <Countdown to={offer.startsAt} label="Bắt đầu" />
        </div>
      </>
    );
  }
  return (
    <>
      <VariantPrice {...resolveVariantPrice(variant, offer, offer.startsAt)} />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <Badge tone="signal">Flash sale</Badge>
        <span>
          Còn{" "}
          <span className="font-mono font-semibold tabular">
            {flashUnitsLeft(offer)}/{offer.quota}
          </span>{" "}
          suất
        </span>
        <Countdown to={offer.endsAt} label="Kết thúc" />
      </div>
    </>
  );
}

function StockBadge({ variant }: { variant: VariantDTO }) {
  const tone: Record<
    VariantDTO["stock"]["level"],
    ComponentProps<typeof Badge>["tone"]
  > = { in: "ok", low: "warn", out: "danger" };
  return (
    <span aria-live="polite">
      <Badge tone={tone[variant.stock.level]}>
        {stockLabel(variant.stock)}
      </Badge>
    </span>
  );
}

function OptionPicker({
  group,
  onChoose,
}: {
  group: ReturnType<typeof optionStates>[number];
  onChoose: (value: string) => void;
}) {
  const name = useId();
  const ref = useRef<HTMLFieldSetElement>(null);
  useEarlyChoices(ref);
  const selected = group.values.find((item) => item.selected)?.value;
  return (
    <fieldset ref={ref} className="flex min-w-0 flex-col">
      <legend className="mb-2 text-sm">
        <span className="font-medium">{group.name}</span>
        {selected ? <span className="text-ink-2">: {selected}</span> : null}
      </legend>
      <div className="flex flex-wrap gap-2">
        {group.values.map((item) => {
          const note = !item.available
            ? "không có cho lựa chọn hiện tại"
            : item.soldOut
              ? "hết hàng"
              : null;
          return (
            <label
              key={item.value}
              className={cn(
                "relative inline-flex min-h-10 cursor-pointer items-center rounded-xs border px-3 text-sm transition-colors duration-150",
                "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink",
                item.selected
                  ? "border-ink bg-ink text-paper"
                  : "border-rule-strong hover:border-ink",
                // Dimmed and struck through: no such combination, or sold out.
                note !== null && "line-through",
                note !== null && !item.selected && "text-ink-2",
                !item.available &&
                  "cursor-not-allowed border-dashed opacity-60 hover:border-rule-strong",
              )}
            >
              <input
                type="radio"
                name={name}
                value={item.value}
                checked={item.selected}
                disabled={!item.available}
                onChange={() => onChoose(item.value)}
                className="sr-only"
              />
              {item.value}
              {note ? <span className="sr-only"> ({note})</span> : null}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
