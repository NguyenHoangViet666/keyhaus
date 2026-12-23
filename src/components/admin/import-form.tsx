"use client";

import Link from "next/link";
import { useRef, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClasses } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import {
  confirmImportAction,
  previewImportAction,
} from "@/lib/actions/admin/products";
import type { ImportPreview } from "@/lib/admin/product-import";

const EFFECTS = {
  new_product: "Sản phẩm mới",
  new_variant: "Biến thể mới",
  update: "Cập nhật",
} as const;

type State =
  | { step: "choose" }
  | { step: "checked"; preview: ImportPreview }
  | { step: "done"; rows: number; products: number };

/**
 * Choose a file, see every row, then import. The file is read once and the
 * same bytes are sent both times; the server checks them again anyway.
 */
export function ImportForm() {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [state, setState] = useState<State>({ step: "choose" });
  const [busy, setBusy] = useState<"check" | "import" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [onlyErrors, setOnlyErrors] = useState(false);

  const body = (chosen: File) => {
    const formData = new FormData();
    formData.set("file", chosen);
    return formData;
  };
  const messageOf = (failure: {
    error: string;
    fieldErrors?: Record<string, string[]>;
  }) => failure.fieldErrors?.file?.[0] ?? failure.error;

  const check = async (chosen: File) => {
    setBusy("check");
    setProblem(null);
    setState({ step: "choose" });
    try {
      // A copy: editing the file on disk would make the second sending fail.
      const copy = new File([await chosen.arrayBuffer()], chosen.name);
      setFile(copy);
      const result = await previewImportAction(null, body(copy));
      if (result.ok) {
        setState({ step: "checked", preview: result.data });
        setOnlyErrors(result.data.invalid > 0);
      } else {
        setProblem(messageOf(result));
      }
    } catch {
      setProblem("Chưa đọc được file. Chọn lại rồi thử lần nữa.");
    }
    setBusy(null);
  };

  const confirm = async () => {
    if (!file) return;
    setBusy("import");
    setProblem(null);
    try {
      const result = await confirmImportAction(null, body(file));
      if (!result.ok) {
        setProblem(messageOf(result));
      } else if (result.data.done) {
        const { rows, products } = result.data;
        setState({ step: "done", rows, products });
      } else {
        setState({ step: "checked", preview: result.data.preview });
        setProblem(
          "Dữ liệu cửa hàng vừa đổi nên file có dòng lỗi. Chưa ghi gì.",
        );
      }
    } catch {
      setProblem("Chưa nhập được file. Chưa ghi gì, thử lại sau.");
    }
    setBusy(null);
  };

  if (state.step === "done") {
    return (
      <Alert tone="ok" title={`Đã nhập ${state.rows} dòng`}>
        <p>{state.products} sản phẩm đã được tạo hoặc cập nhật.</p>
        <p className="mt-3 flex flex-wrap gap-2">
          <Link
            href="/admin/products"
            className={buttonClasses({ variant: "secondary", size: "sm" })}
          >
            Xem sản phẩm
          </Link>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setFile(null);
              setState({ step: "choose" });
            }}
          >
            Nhập file khác
          </Button>
        </p>
      </Alert>
    );
  }

  const preview = state.step === "checked" ? state.preview : null;
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={input}
          type="file"
          accept=".csv,text/csv"
          aria-label="File CSV sản phẩm"
          className="sr-only"
          tabIndex={-1}
          onChange={(event) => {
            const chosen = event.target.files?.[0];
            event.target.value = "";
            if (chosen) void check(chosen);
          }}
        />
        <Button
          variant={preview ? "secondary" : "primary"}
          loading={busy === "check"}
          loadingLabel="Đang kiểm tra file"
          disabled={busy !== null}
          onClick={() => input.current?.click()}
        >
          {preview ? "Chọn file khác" : "Chọn file CSV"}
        </Button>
        {file ? (
          <span className="font-mono text-sm break-all">{file.name}</span>
        ) : null}
      </div>
      {problem ? <Alert tone="danger">{problem}</Alert> : null}

      {preview ? (
        <>
          <Alert
            tone={preview.invalid > 0 ? "danger" : "ok"}
            title={
              preview.invalid > 0
                ? `${preview.invalid} trong ${preview.rows.length} dòng có lỗi`
                : `${preview.rows.length} dòng hợp lệ`
            }
          >
            {preview.invalid > 0
              ? "Sửa file rồi chọn lại. Còn một dòng lỗi thì chưa ghi gì cả."
              : `Sẽ tạo ${preview.newProducts} sản phẩm và cập nhật ${preview.updatedProducts} sản phẩm. Chưa ghi gì cho tới khi bạn bấm nhập.`}
          </Alert>
          <div className="flex flex-wrap items-center gap-3">
            {preview.invalid === 0 ? (
              <Button
                loading={busy === "import"}
                loadingLabel="Đang nhập"
                disabled={busy !== null}
                onClick={() => void confirm()}
              >
                Nhập {preview.rows.length} dòng
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                aria-pressed={onlyErrors}
                onClick={() => setOnlyErrors(!onlyErrors)}
              >
                {onlyErrors ? "Hiện mọi dòng" : "Chỉ hiện dòng lỗi"}
              </Button>
            )}
          </div>
          <PreviewTable preview={preview} onlyErrors={onlyErrors} />
        </>
      ) : null}
    </div>
  );
}

function PreviewTable({
  preview,
  onlyErrors,
}: {
  preview: ImportPreview;
  onlyErrors: boolean;
}) {
  const rows =
    onlyErrors && preview.invalid > 0
      ? preview.rows.filter((row) => row.problems.length > 0)
      : preview.rows;
  return (
    <Table label="Xem trước file">
      <TableHead>
        <TableRow>
          <TableHeaderCell numeric>Dòng</TableHeaderCell>
          <TableHeaderCell>Kết quả</TableHeaderCell>
          <TableHeaderCell>product_slug</TableHeaderCell>
          <TableHeaderCell>sku</TableHeaderCell>
          <TableHeaderCell>options</TableHeaderCell>
          <TableHeaderCell numeric>price</TableHeaderCell>
          <TableHeaderCell numeric>stock</TableHeaderCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.line} className="align-top">
            <TableCell numeric>{row.line}</TableCell>
            <TableCell className="min-w-72">
              {row.problems.length > 0 ? (
                <ul className="text-danger-text">
                  {row.problems.map((problem) => (
                    <li key={problem}>{problem}</li>
                  ))}
                </ul>
              ) : row.effect ? (
                <Badge tone={row.effect === "update" ? "neutral" : "ok"}>
                  {EFFECTS[row.effect]}
                </Badge>
              ) : null}
            </TableCell>
            <TableCell className="font-mono text-xs">{row.slug}</TableCell>
            <TableCell className="font-mono text-xs">{row.sku}</TableCell>
            <TableCell>{row.options}</TableCell>
            <TableCell numeric>{row.price}</TableCell>
            <TableCell numeric>{row.stock}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
