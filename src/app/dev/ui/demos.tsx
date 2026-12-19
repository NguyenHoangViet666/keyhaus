"use client";

import { Check, Trash2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Drawer } from "@/components/ui/drawer";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PriceTag } from "@/components/ui/price-tag";
import { QuantityInput } from "@/components/ui/quantity-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { Tab, TabList, TabPanel, Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";

export function DialogDemo() {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Mở dialog
      </Button>
      <Button variant="danger" onClick={() => setConfirm(true)}>
        Hủy đơn hàng
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Đăng nhập để lưu sản phẩm yêu thích"
        description="Danh sách yêu thích gắn với tài khoản, xem được trên mọi thiết bị."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Để sau
            </Button>
            <Button onClick={() => setOpen(false)}>Đăng nhập</Button>
          </>
        }
      >
        <p>
          Esc, nút đóng hoặc bấm ra ngoài đều đóng hộp thoại. Phím Tab chỉ đi
          vòng trong hộp thoại.
        </p>
      </Dialog>
      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        size="sm"
        title="Hủy đơn KH261219-7XQ4M?"
        description="Kho, mã giảm giá và điểm đã dùng sẽ được hoàn lại."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(false)}>
              Giữ đơn
            </Button>
            <Button
              variant="danger"
              leadingIcon={<Trash2 aria-hidden />}
              onClick={() => setConfirm(false)}
            >
              Hủy đơn
            </Button>
          </>
        }
      />
    </div>
  );
}

export function DrawerDemo() {
  const [side, setSide] = useState<"left" | "right" | null>(null);
  const [qty, setQty] = useState(2);
  const unit = 1_890_000;
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" onClick={() => setSide("right")}>
        Giỏ mini (phải)
      </Button>
      <Button variant="secondary" onClick={() => setSide("left")}>
        Menu (trái)
      </Button>
      <Drawer
        open={side === "right"}
        onClose={() => setSide(null)}
        title="Giỏ hàng · 1 sản phẩm"
        footer={
          <div className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-ink-2">Tạm tính</span>
              <PriceTag price={unit * qty} />
            </div>
            <Button fullWidth size="lg" onClick={() => setSide(null)}>
              Thanh toán
            </Button>
          </div>
        }
      >
        <div className="flex gap-3 border-b border-rule px-5 py-4">
          <div aria-hidden className="size-16 shrink-0 bg-paper-2" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <p className="text-sm font-medium">Ferrum Labs F75 Pro</p>
            <p className="font-mono text-xs text-ink-2">
              Gateron Yellow / Trắng · FL-F75P-GY-WH
            </p>
            <div className="flex items-center justify-between gap-2">
              <QuantityInput
                size="sm"
                value={qty}
                onChange={setQty}
                label="Số lượng Ferrum Labs F75 Pro"
              />
              <PriceTag price={unit} size="sm" />
            </div>
          </div>
        </div>
      </Drawer>
      <Drawer
        open={side === "left"}
        onClose={() => setSide(null)}
        side="left"
        title="Menu"
      >
        <ul className="py-2">
          {["Bàn phím", "Switch", "Keycap", "Kê tay", "Lót chuột"].map(
            (item) => (
              <li key={item}>
                <a
                  href="#drawer"
                  onClick={() => setSide(null)}
                  className="flex min-h-11 items-center px-5 text-sm font-medium hover:bg-paper-2"
                >
                  {item}
                </a>
              </li>
            ),
          )}
        </ul>
      </Drawer>
    </div>
  );
}

export function ToastDemo() {
  const { toast } = useToast();
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="secondary"
        onClick={() =>
          toast({
            title: "Đã thêm vào giỏ",
            description: "Ferrum Labs F75 Pro · Gateron Yellow / Trắng",
            tone: "success",
          })
        }
      >
        Toast thành công
      </Button>
      <Button
        variant="secondary"
        onClick={() =>
          toast({
            title: "So sánh tối đa 3 sản phẩm",
            description:
              "Bỏ bớt một sản phẩm trong danh sách so sánh rồi thêm lại.",
          })
        }
      >
        Toast thông tin
      </Button>
      <Button
        variant="secondary"
        onClick={() =>
          toast({
            title: "Mã giảm giá đã hết lượt dùng",
            description: "Thử mã khác hoặc đặt hàng không dùng mã.",
            tone: "error",
          })
        }
      >
        Toast lỗi
      </Button>
    </div>
  );
}

export function QuantityDemo() {
  const [value, setValue] = useState(1);
  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="flex flex-col gap-1.5">
        <span className="eyebrow text-ink-2">Mặc định (1–10)</span>
        <QuantityInput value={value} onChange={setValue} />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="eyebrow text-ink-2">Còn 3 chiếc</span>
        <QuantityInput defaultValue={3} max={3} />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="eyebrow text-ink-2">Nhỏ</span>
        <QuantityInput size="sm" defaultValue={2} />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="eyebrow text-ink-2">Tắt</span>
        <QuantityInput defaultValue={1} disabled />
      </div>
    </div>
  );
}

export function TabsDemo() {
  return (
    <Tabs defaultValue="specs">
      <TabList aria-label="Thông tin sản phẩm">
        <Tab value="specs">Thông số</Tab>
        <Tab value="description">Mô tả</Tab>
        <Tab value="reviews">Đánh giá (12)</Tab>
        <Tab value="qa" disabled>
          Hỏi đáp
        </Tab>
      </TabList>
      <TabPanel value="specs">
        <p className="text-sm leading-6">
          Layout 75%, gasket mount, mạch hot-swap 5 pin, kết nối có dây,
          Bluetooth 5.1 và 2.4GHz.
        </p>
      </TabPanel>
      <TabPanel value="description">
        <p className="text-sm leading-6">
          Vỏ nhôm CNC nặng 1,9kg, foam PORON giữa plate và PCB, keycap PBT
          double-shot.
        </p>
      </TabPanel>
      <TabPanel value="reviews">
        <p className="text-sm leading-6">
          Dùng mũi tên trái/phải, Home, End để chuyển tab.
        </p>
      </TabPanel>
      <TabPanel value="qa">
        <p className="text-sm leading-6">Tab này đang tắt.</p>
      </TabPanel>
    </Tabs>
  );
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function SubmitDemo() {
  const [sent, setSent] = useState<string | null>(null);
  return (
    <form
      action={async (data: FormData) => {
        await wait(1500);
        setSent(String(data.get("coupon") ?? ""));
      }}
      className="flex flex-col gap-3 sm:flex-row sm:items-end"
    >
      <Field label="Mã giảm giá" hint="Thử nhập CHAOBAN rồi bấm Áp dụng.">
        <Input name="coupon" placeholder="Nhập mã" className="uppercase" />
      </Field>
      <SubmitButton variant="secondary" loadingLabel="Đang kiểm tra mã">
        Áp dụng
      </SubmitButton>
      {sent !== null ? (
        <p
          role="status"
          className="flex items-center gap-1 text-sm text-ok-text sm:pb-2.5"
        >
          <Check aria-hidden className="size-4" /> Đã gửi: {sent || "(trống)"}
        </p>
      ) : null}
    </form>
  );
}
