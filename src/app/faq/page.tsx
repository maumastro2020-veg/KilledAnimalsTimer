import type { Metadata } from "next";
import Link from "next/link";
import { getFaqCategories } from "@/lib/notion";
import { RichText } from "@/components/RichText";

export const metadata: Metadata = {
  title: "Vegan FAQ",
};

export const revalidate = 3600;

export default async function FaqPage() {
  const FAQ_CATEGORIES = await getFaqCategories();

  return (
    <div className="flex flex-1 flex-col items-center bg-zinc-50 px-6 py-16 font-sans dark:bg-black">
      <main className="flex w-full max-w-2xl flex-col gap-10">
        <div className="flex flex-col gap-3 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Vegan FAQ
          </h1>
          <p className="text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
            Straight answers to the questions that come up most in real conversations.
          </p>
          <p className="text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
            We also recommend reading the{" "}
            <Link
              href="/fuq"
              className="font-medium text-emerald-700 underline hover:no-underline dark:text-emerald-500"
            >
              FUQ
            </Link>{" "}
            (frequently unasked questions) and the{" "}
            <Link
              href="/resources"
              className="font-medium text-emerald-700 underline hover:no-underline dark:text-emerald-500"
            >
              Resources
            </Link>{" "}
            page.
          </p>
          <p className="text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
            Are we missing a question, or want to see something here?{" "}
            <Link
              href="/contact"
              className="font-medium text-emerald-700 underline hover:no-underline dark:text-emerald-500"
            >
              Send us a message
            </Link>
            .
          </p>
        </div>

        <div className="flex flex-col gap-8">
          {FAQ_CATEGORIES.map((category) => (
            <section key={category.category} className="flex flex-col gap-3">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-500">
                {category.category}
              </h2>
              <div className="flex flex-col divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-950">
                {category.items.map((item) => (
                  <details
                    key={item.question}
                    className="group px-4 py-3 open:pb-4"
                  >
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium text-zinc-950 marker:content-none dark:text-zinc-50">
                      {item.question}
                      <span className="shrink-0 text-zinc-400 transition-transform group-open:rotate-45">
                        +
                      </span>
                    </summary>
                    <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                      <RichText segments={item.answer} />
                    </p>
                  </details>
                ))}
              </div>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
