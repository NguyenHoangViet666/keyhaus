import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AboutProduct } from "@/components/admin/about-product";
import { ActionDialog } from "@/components/admin/action-dialog";
import { AdminHeading, AdminPage } from "@/components/admin/admin-heading";
import { AdminSkeleton } from "@/components/admin/admin-skeleton";
import {
  FilterBar,
  ListResult,
  optionsOf,
  SearchFilter,
  SelectFilter,
} from "@/components/admin/list-parts";
import { RowActions } from "@/components/admin/row-actions";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import {
  answerQuestionAction,
  setQuestionStatusAction,
} from "@/lib/actions/admin/feedback";
import { requireRole } from "@/lib/auth/dal";
import { STAFF_ROLES } from "@/lib/auth/types";
import {
  listQuestions,
  readQuestionFilters,
  type AdminQuestionRow,
} from "@/lib/data/admin/feedback";
import { formatDateTimeVN } from "@/lib/domain/datetime";
import type { QuestionStatus } from "@/lib/domain/enums";
import { ANSWER_MAX, QUESTION_STATUS_LABELS } from "@/lib/domain/questions";
import { parsePageParam } from "@/lib/ui/pagination";

export const metadata: Metadata = {
  title: "Hỏi đáp",
};

const PATH = "/admin/questions";

const TONES: Record<QuestionStatus, BadgeTone> = {
  pending: "warn",
  published: "ok",
  hidden: "neutral",
};

export default function QuestionsPage(props: PageProps<"/admin/questions">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Questions {...props} />
    </Suspense>
  );
}

async function Questions({ searchParams }: PageProps<"/admin/questions">) {
  await requireRole(STAFF_ROLES, PATH);
  const params = await searchParams;
  const filters = readQuestionFilters(params);
  const page = await listQuestions(filters, parsePageParam(params.page));

  return (
    <AdminPage>
      <AdminHeading
        title="Hỏi đáp"
        description="Câu hỏi chỉ hiện ở trang sản phẩm khi đã có câu trả lời."
      />
      <FilterBar pathname={PATH} filters={filters}>
        <SearchFilter
          value={filters.q}
          placeholder="Sản phẩm, khách, nội dung"
        />
        <SelectFilter
          name="status"
          label="Trạng thái"
          value={filters.status}
          options={optionsOf(QUESTION_STATUS_LABELS)}
        />
      </FilterBar>
      <ListResult
        page={page}
        pathname={PATH}
        filters={filters}
        unit="câu hỏi"
        empty={{
          title: "Chưa có câu hỏi nào",
          description: "Khách hỏi ở cuối trang sản phẩm.",
          action: (
            <Link href="/" className={buttonClasses({ variant: "secondary" })}>
              Mở cửa hàng
            </Link>
          ),
        }}
      >
        <Table label="Danh sách câu hỏi">
          <TableHead>
            <TableRow>
              <TableHeaderCell>Câu hỏi</TableHeaderCell>
              <TableHeaderCell>Sản phẩm</TableHeaderCell>
              <TableHeaderCell>Trạng thái</TableHeaderCell>
              <TableHeaderCell>
                <span className="sr-only">Thao tác</span>
              </TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {page.items.map((question) => (
              <TableRow key={question.id} className="align-top">
                <TableCell className="min-w-80">
                  <p className="max-w-2xl font-medium">{question.question}</p>
                  {question.answer ? (
                    <p className="mt-2 max-w-2xl border-l border-rule-strong pl-3 whitespace-pre-line text-ink-2">
                      {question.answer}
                      <span className="block text-xs">
                        {question.answeredBy ?? "KeyHaus"}
                      </span>
                    </p>
                  ) : null}
                </TableCell>
                <TableCell className="min-w-56">
                  <AboutProduct product={question.product} hash="hoi-dap" />
                  <p className="text-xs text-ink-2">
                    {question.customer},{" "}
                    {formatDateTimeVN(new Date(question.at))}
                  </p>
                </TableCell>
                <TableCell>
                  <Badge tone={TONES[question.status]}>
                    {QUESTION_STATUS_LABELS[question.status]}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Actions question={question} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ListResult>
    </AdminPage>
  );
}

function Actions({ question }: { question: AdminQuestionRow }) {
  const whose = `câu hỏi của ${question.customer} về ${question.product.name}`;
  const hidden = question.status === "hidden";
  return (
    <RowActions>
      {hidden ? null : (
        <ActionDialog
          trigger={question.answer ? "Sửa trả lời" : "Trả lời"}
          triggerLabel={`${question.answer ? "Sửa trả lời" : "Trả lời"} ${whose}`}
          variant={question.answer ? "secondary" : "primary"}
          title={question.product.name}
          description={question.question}
          action={answerQuestionAction}
          hidden={{ id: question.id }}
          fields={[
            {
              type: "textarea",
              name: "answer",
              label: "Trả lời của KeyHaus",
              required: true,
              rows: 5,
              maxLength: ANSWER_MAX,
              defaultValue: question.answer ?? "",
              hint: question.answer
                ? "Sửa thì không gửi email lần nữa."
                : "Câu hỏi hiện công khai và khách nhận được email.",
            },
          ]}
          submitLabel="Lưu câu trả lời"
        />
      )}
      <ActionDialog
        trigger={hidden ? "Hiện" : "Ẩn"}
        triggerLabel={`${hidden ? "Hiện" : "Ẩn"} ${whose}`}
        variant="ghost"
        title={hidden ? "Hiện lại câu hỏi này?" : "Ẩn câu hỏi này?"}
        description={
          hidden
            ? "Đã có câu trả lời thì hiện ngay ở trang sản phẩm, chưa có thì về hàng chờ trả lời."
            : "Câu hỏi không hiện ở trang sản phẩm. Khách không nhận được thông báo."
        }
        action={setQuestionStatusAction}
        hidden={{
          id: question.id,
          status: hidden ? "published" : "hidden",
        }}
        submitLabel={hidden ? "Hiện câu hỏi" : "Ẩn câu hỏi"}
        danger={!hidden}
      />
    </RowActions>
  );
}
