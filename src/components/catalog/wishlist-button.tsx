"use client";

import { Heart } from "lucide-react";
import Link from "next/link";
import { Suspense, use, useOptimistic, useState, useTransition } from "react";

import { Button, buttonClasses } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { setWishlistAction } from "@/lib/actions/shop";
import { loginPathFor } from "@/lib/auth/safe-redirect";
import { cn } from "@/lib/cn";
import type { ProductViewer } from "@/lib/data/viewer";

type Props = {
  productId: number;
  /** Read per request; the button waits for it behind <Suspense>. */
  viewer: Promise<ProductViewer>;
};

const label = (saved: boolean) => (saved ? "Đã yêu thích" : "Yêu thích");

/** "Yêu thích" on the product page. Asks visitors to sign in first. */
export function WishlistButton(props: Props) {
  return (
    <Suspense
      fallback={
        <Button
          variant="secondary"
          disabled
          leadingIcon={<Heart aria-hidden />}
        >
          {label(false)}
        </Button>
      }
    >
      <Toggle {...props} />
    </Suspense>
  );
}

function Toggle({ productId, viewer }: Props) {
  const { signedIn, wishlisted } = use(viewer);
  const { toast } = useToast();
  const [pending, startTransition] = useTransition();
  const [saved, setSaved] = useOptimistic(wishlisted);
  // Set when the dialog opens, so the visitor comes back to this variant.
  const [loginHref, setLoginHref] = useState<string | null>(null);

  const here = () => `${window.location.pathname}${window.location.search}`;

  const onClick = () => {
    if (!signedIn) {
      setLoginHref(loginPathFor(here()));
      return;
    }
    const wanted = !saved;
    startTransition(async () => {
      setSaved(wanted);
      const result = await setWishlistAction({
        productId,
        wanted,
        path: here(),
      });
      toast(
        result.ok
          ? { tone: "success", title: result.message ?? label(wanted) }
          : { tone: "error", title: result.error },
      );
    });
  };

  return (
    <>
      <Button
        variant="secondary"
        aria-pressed={saved}
        disabled={pending}
        onClick={onClick}
        leadingIcon={
          <Heart aria-hidden className={cn(saved && "fill-current")} />
        }
      >
        {label(saved)}
      </Button>
      <Dialog
        open={loginHref !== null}
        onClose={() => setLoginHref(null)}
        size="sm"
        title="Đăng nhập để lưu yêu thích"
        description="Danh sách yêu thích gắn với tài khoản, mở máy nào cũng thấy."
        footer={
          <>
            <Button variant="ghost" onClick={() => setLoginHref(null)}>
              Để sau
            </Button>
            <Link
              href={loginHref ?? "/login"}
              onClick={() => setLoginHref(null)}
              className={buttonClasses()}
            >
              Đăng nhập
            </Link>
          </>
        }
      />
    </>
  );
}
