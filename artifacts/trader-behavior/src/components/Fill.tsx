import { isValidElement, type ReactNode } from "react";
import { withForms } from "@/lib/say";

const textOf = (n: ReactNode): string =>
  Array.isArray(n) ? n.map(textOf).join("") : isValidElement<{ children?: ReactNode }>(n) ? textOf(n.props.children) : typeof n === "string" || typeof n === "number" ? String(n) : "";

/** A sentence whose {blanks} are page elements, so numbers and amounts keep their own direction and colour. */
export function Fill({ text, parts }: { text: string; parts: Record<string, ReactNode> }) {
  return (
    <>
      {withForms(text, k => textOf(parts[k])).split(/(\{\w+\}[.,:;،؛]?)/).map((piece, i) => {
        const blank = /^\{(\w+)\}(.?)$/.exec(piece);
        // The mark after a blank stays on its line, so a full stop never starts one.
        // A bare number gets its own element: "5." alone has no letter to read its direction from, and Arabic would show ".5".
        const part = blank && parts[blank[1]], bare = typeof part === "string" || typeof part === "number";
        const mark = blank?.[2] === "." && textOf(part).endsWith(".") ? "" : blank?.[2];
        return blank ? <span key={i} className={mark && (typeof part === "string" && part.length > 24 ? "md:whitespace-nowrap" : "whitespace-nowrap")}>{bare && mark ? <bdi>{part}</bdi> : part}{mark}</span> : piece;
      })}
    </>
  );
}
