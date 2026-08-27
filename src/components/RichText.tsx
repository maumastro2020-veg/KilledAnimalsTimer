import type { RichTextItemResponse } from "@notionhq/client/build/src/api-endpoints";

export function RichText({ segments }: { segments: RichTextItemResponse[] }) {
  return (
    <>
      {segments.map((segment, index) => {
        let node: React.ReactNode = segment.plain_text;

        if (segment.annotations.code) {
          node = (
            <code className="rounded bg-zinc-100 px-1 py-0.5 text-[0.85em] dark:bg-zinc-800">
              {node}
            </code>
          );
        }
        if (segment.annotations.bold) node = <strong>{node}</strong>;
        if (segment.annotations.italic) node = <em>{node}</em>;
        if (segment.href) {
          node = (
            <a
              href={segment.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-700 underline underline-offset-2 dark:text-emerald-500"
            >
              {node}
            </a>
          );
        }

        return <span key={index}>{node}</span>;
      })}
    </>
  );
}
