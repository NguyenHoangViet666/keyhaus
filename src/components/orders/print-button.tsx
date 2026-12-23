"use client";

import { Printer } from "lucide-react";

import { Button } from "@/components/ui/button";

export function PrintButton() {
  return (
    <Button leadingIcon={<Printer aria-hidden />} onClick={() => print()}>
      In hóa đơn
    </Button>
  );
}
