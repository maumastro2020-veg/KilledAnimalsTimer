import { RichText } from "@/components/RichText";
import type { RichTextItemResponse } from "@notionhq/client/build/src/api-endpoints";

export function EntryCard({
  title,
  note,
  thumbnail,
  link,
}: {
  title: string;
  note: RichTextItemResponse[];
  thumbnail: string | null;
  link: string | null;
}) {
  const Tag = link ? "a" : "div";

  return (
    <Tag
      {...(link ? { href: link, target: "_blank", rel: "noopener noreferrer" } : {})}
      className="flex flex-col gap-3 px-4 py-4 transition-colors hover:bg-zinc-50 sm:flex-row sm:items-start sm:gap-5 dark:hover:bg-zinc-900"
    >
      <span className="flex h-48 w-48 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-zinc-100 dark:bg-zinc-800">
        {thumbnail ? (
          // eslint-disable-next-line @next/next/no-img-element -- arbitrary external URL, not worth wiring up next/image remotePatterns for a thumbnail
          <img src={thumbnail} alt="" className="h-full w-full object-cover" />
        ) : (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            className="h-12 w-12 text-zinc-400 dark:text-zinc-600"
          >
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <path d="M21 15l-5-5L5 21" />
          </svg>
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-start gap-1.5">
          <span className="line-clamp-2 text-lg font-medium text-zinc-950 dark:text-zinc-50">
            {title}
          </span>
          {link && (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              className="mt-1.5 h-4 w-4 shrink-0 text-zinc-400 dark:text-zinc-500"
            >
              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
              <polyline points="15 3 21 3 21 9" />
              <line x1="10" y1="14" x2="21" y2="3" />
            </svg>
          )}
        </span>
        <span className="text-[0.9375rem] leading-[1.4] text-zinc-500 dark:text-zinc-400">
          <RichText segments={note} />
        </span>
      </span>
    </Tag>
  );
}
