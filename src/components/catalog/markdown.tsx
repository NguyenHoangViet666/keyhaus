import Link from "next/link";
import { Fragment, type ReactNode } from "react";

import { parseMarkdown, type Inline } from "@/lib/domain/markdown";

/**
 * Renders the Markdown subset as React elements. No HTML string is ever
 * built, so a description cannot inject markup (PLAN 13).
 */
export function Markdown({ source }: { source: string }) {
  return (
    <div className="flex max-w-prose flex-col gap-4 text-base leading-7">
      {parseMarkdown(source).map((block, index) => {
        if (block.type === "heading") {
          const Heading = block.level === 2 ? "h3" : "h4";
          return (
            <Heading key={index} className="mt-2 text-lg leading-7">
              {inline(block.children)}
            </Heading>
          );
        }
        if (block.type === "list") {
          const List = block.ordered ? "ol" : "ul";
          return (
            <List
              key={index}
              className={
                block.ordered
                  ? "list-decimal space-y-1 pl-6 marker:font-mono marker:text-ink-2"
                  : "list-[square] space-y-1 pl-5 marker:text-ink-2"
              }
            >
              {block.items.map((item, position) => (
                <li key={position}>{inline(item)}</li>
              ))}
            </List>
          );
        }
        return <p key={index}>{inline(block.children)}</p>;
      })}
    </div>
  );
}

function inline(nodes: Inline[]): ReactNode {
  return nodes.map((node, index) => {
    switch (node.type) {
      case "text":
        return <Fragment key={index}>{node.text}</Fragment>;
      case "strong":
        return <strong key={index}>{inline(node.children)}</strong>;
      case "em":
        return <em key={index}>{inline(node.children)}</em>;
      case "code":
        return (
          <code key={index} className="bg-paper-2 px-1 font-mono text-sm">
            {node.text}
          </code>
        );
      case "link":
        return node.href.startsWith("/") ? (
          <Link
            key={index}
            href={node.href}
            className="underline underline-offset-4"
          >
            {inline(node.children)}
          </Link>
        ) : (
          <a
            key={index}
            href={node.href}
            rel="noopener noreferrer nofollow"
            className="underline underline-offset-4"
          >
            {inline(node.children)}
          </a>
        );
    }
  });
}
