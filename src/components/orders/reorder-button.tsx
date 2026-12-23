"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Alert } from "@/components/ui/alert";
import { Button, type ButtonVariant } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { reorderAction } from "@/lib/actions/orders";
import type { ReorderResult } from "@/lib/cart/service";

/**
 * "Mua lại": puts the goods back into the cart. When all of them fit, the
 * cart opens; otherwise the page stays and names what is missing.
 */
export function ReorderButton({
  code,
  variant = "secondary",
}: {
  code: string;
  variant?: ButtonVariant;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, startTransition] = useTransition();
  const [partial, setPartial] = useState<ReorderResult | null>(null);

  const reorder = () =>
    startTransition(async () => {
      let answer;
      try {
        answer = await reorderAction({ code });
      } catch {
        toast({
          tone: "error",
          title: "Chưa thêm được vào giỏ. Kiểm tra mạng rồi thử lại.",
        });
        return;
      }
      if (!answer.ok) {
        toast({ tone: "error", title: answer.error });
        return;
      }
      const { added, problems } = answer.data;
      startTransition(() => {
        setPartial(problems.length > 0 ? answer.data : null);
        if (problems.length > 0) return;
        toast({ tone: "success", title: `Đã thêm ${added} chiếc vào giỏ.` });
        router.push("/cart");
      });
    });

  return (
    <div className="flex flex-col gap-3">
      <Button
        variant={variant}
        loading={pending}
        loadingLabel="Đang thêm vào giỏ"
        className="self-start"
        onClick={reorder}
      >
        Mua lại
      </Button>
      {partial ? (
        <Alert
          tone={partial.added > 0 ? "info" : "danger"}
          title={
            partial.added > 0
              ? `Đã thêm ${partial.added} chiếc vào giỏ, còn thiếu:`
              : "Không thêm được sản phẩm nào vào giỏ:"
          }
        >
          <ul className="list-disc pl-4">
            {partial.problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
          {partial.added > 0 ? (
            <Link
              href="/cart"
              className="font-medium underline underline-offset-4"
            >
              Xem giỏ hàng
            </Link>
          ) : null}
        </Alert>
      ) : null}
    </div>
  );
}
