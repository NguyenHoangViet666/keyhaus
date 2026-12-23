"use client";

import { ArrowLeft, ArrowRight, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState, type DragEvent } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { PRODUCT_LIMITS as LIMITS } from "@/lib/domain/product-rules";

import { IMAGE_TYPES, type useImageUpload } from "../use-image-upload";
import { moveItem } from "./draft";
import type { PanelProps } from "./product-editor";

/**
 * Gallery: several files at once, sorted by dragging or with the arrow
 * buttons, which also work on a touch screen and with the keyboard.
 */
export function ImagesPanel({
  draft,
  change,
  errors,
  upload,
}: PanelProps & { upload: ReturnType<typeof useImageUpload> }) {
  const { images } = draft;
  const list = useRef<HTMLUListElement>(null);
  const [dragged, setDragged] = useState<string | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const [dropping, setDropping] = useState(false);
  const [news, setNews] = useState("");
  // Moving a node in the page takes the focus away from it.
  const refocus = useRef<{ key: string; step: number } | null>(null);
  const room = LIMITS.images - images.length;

  useEffect(() => {
    const wanted = refocus.current;
    refocus.current = null;
    if (!wanted) return;
    const row = list.current?.querySelector(`[data-image="${wanted.key}"]`);
    const buttons = [
      ...(row?.querySelectorAll<HTMLButtonElement>("button[data-step]") ?? []),
    ];
    const same = buttons.find(
      (button) => button.dataset.step === String(wanted.step),
    );
    // At the end of the list that arrow is off: use the other one.
    (same?.disabled
      ? buttons.find((button) => !button.disabled)
      : same
    )?.focus();
  }, [images]);

  const send = (files: FileList | null) => {
    void upload.upload([...(files ?? [])].slice(0, room));
  };
  const move = (from: number, to: number) => {
    change({ images: moveItem(images, from, to) });
    setNews(`Ảnh ${from + 1} chuyển tới vị trí ${to + 1}.`);
  };
  const isFile = (event: DragEvent) =>
    event.dataTransfer.types.includes("Files");

  return (
    <div className="flex flex-col gap-4">
      <label
        className={cn(
          "flex min-h-28 flex-col items-center justify-center gap-1 border border-dashed border-rule-strong p-4 text-center text-sm focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink",
          room > 0 && !upload.busy
            ? "cursor-pointer hover:border-ink"
            : "text-ink-2",
          dropping && "border-ink bg-paper-2",
        )}
        onDragOver={(event) => {
          if (!isFile(event)) return;
          event.preventDefault();
          setDropping(true);
        }}
        onDragLeave={() => setDropping(false)}
        onDrop={(event) => {
          if (!isFile(event)) return;
          event.preventDefault();
          setDropping(false);
          send(event.dataTransfer.files);
        }}
      >
        <input
          type="file"
          multiple
          accept={IMAGE_TYPES}
          disabled={upload.busy || room <= 0}
          className="sr-only"
          onChange={(event) => {
            send(event.target.files);
            event.target.value = "";
          }}
        />
        <span className="font-medium">
          {upload.busy ? "Đang tải ảnh lên" : "Chọn ảnh hoặc kéo thả vào đây"}
        </span>
        <span className="text-xs text-ink-2">
          {room > 0
            ? `JPG, PNG hoặc WebP, mỗi ảnh tối đa ${upload.limit.toLocaleString("vi-VN")} MB. Thêm được ${room} ảnh nữa.`
            : `Đã đủ ${LIMITS.images} ảnh. Bỏ bớt rồi mới thêm được.`}
        </span>
      </label>
      {upload.problems.length > 0 ? (
        <ul role="alert" className="text-sm text-danger-text">
          {upload.problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      ) : null}
      <FieldError role="alert">{errors.images?.[0]}</FieldError>
      <p aria-live="polite" className="sr-only">
        {news}
      </p>

      {images.length > 0 ? (
        <>
          <p className="text-sm text-ink-2">
            Ảnh 1 là ảnh đại diện. Kéo ảnh, hoặc bấm mũi tên, để đổi thứ tự. Bấm
            Lưu để giữ thứ tự mới.
          </p>
          <ul
            ref={list}
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
          >
            {images.map((image, index) => (
              <li
                key={image.key}
                data-image={image.key}
                className={cn(
                  "flex flex-col gap-3 border border-rule bg-paper p-3",
                  dragged === image.key && "opacity-50",
                  target === index && dragged !== image.key && "border-ink",
                )}
                onDragOver={(event) => {
                  if (dragged === null) return;
                  event.preventDefault();
                  if (target !== index) setTarget(index);
                }}
                onDrop={(event) => {
                  if (dragged === null) return;
                  event.preventDefault();
                  const from = images.findIndex((row) => row.key === dragged);
                  setDragged(null);
                  setTarget(null);
                  if (from !== -1 && from !== index) move(from, index);
                }}
              >
                <div
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData("text/plain", image.key);
                    setDragged(image.key);
                  }}
                  onDragEnd={() => {
                    setDragged(null);
                    setTarget(null);
                  }}
                  className="relative aspect-[4/3] cursor-grab border border-rule bg-photo active:cursor-grabbing"
                >
                  <Image
                    src={image.url}
                    alt={image.alt || `Ảnh ${index + 1}`}
                    fill
                    sizes="(min-width: 1280px) 20vw, (min-width: 640px) 40vw, 90vw"
                    draggable={false}
                    className="object-contain"
                  />
                  <span
                    aria-hidden
                    className="absolute top-2 left-2 bg-photo px-1.5 font-mono text-xs text-photo-ink"
                  >
                    {index + 1}
                  </span>
                </div>
                <Field
                  label="Mô tả ảnh"
                  error={
                    errors[`${image.key}.alt`] ?? errors[`${image.key}.url`]
                  }
                >
                  <Input
                    controlSize="sm"
                    value={image.alt}
                    maxLength={LIMITS.imageAlt}
                    placeholder="Ví dụ: Mặt trước, bản màu trắng"
                    onChange={(event) =>
                      change({
                        images: images.map((row) =>
                          row.key === image.key
                            ? { ...row, alt: event.target.value }
                            : row,
                        ),
                      })
                    }
                  />
                </Field>
                <div className="flex justify-between">
                  <div className="flex">
                    {([-1, 1] as const).map((step) => (
                      <Button
                        key={step}
                        variant="ghost"
                        size="icon"
                        data-step={step}
                        disabled={
                          index + step < 0 || index + step >= images.length
                        }
                        aria-label={`Đưa ảnh ${index + 1} ${step < 0 ? "lên trước" : "ra sau"}`}
                        onClick={() => {
                          refocus.current = { key: image.key, step };
                          move(index, index + step);
                        }}
                      >
                        {step < 0 ? (
                          <ArrowLeft aria-hidden />
                        ) : (
                          <ArrowRight aria-hidden />
                        )}
                      </Button>
                    ))}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Bỏ ảnh ${index + 1}`}
                    onClick={() =>
                      change({
                        images: images.filter((row) => row.key !== image.key),
                      })
                    }
                  >
                    <X aria-hidden />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}
