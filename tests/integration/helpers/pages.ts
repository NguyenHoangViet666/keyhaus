import { Suspense, isValidElement, type ReactNode } from "react";

/** Async components of a page: the ones that read data. */
export function asyncParts(node: ReactNode): Array<() => Promise<ReactNode>> {
  if (Array.isArray(node)) return node.flatMap(asyncParts);
  if (!isValidElement<{ children?: ReactNode }>(node)) return [];
  const { type, props } = node;
  if (typeof type === "function" && type.constructor.name === "AsyncFunction")
    return [() => (type as (props: unknown) => Promise<ReactNode>)(props)];
  if (type !== Suspense && typeof type === "function") return [];
  return asyncParts(props.children);
}
