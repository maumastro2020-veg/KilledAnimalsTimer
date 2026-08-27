import type { Metadata } from "next";
import Link from "next/link";
import { getResourceSections } from "@/lib/notion";
import { EntryCard } from "@/components/EntryCard";

export const metadata: Metadata = {
  title: "Resources",
};

export const revalidate = 3600;

export default async function ResourcesPage() {
  const { featured, sections } = await getResourceSections();

  return (
    <div className="flex flex-1 flex-col items-center bg-zinc-50 px-6 py-16 font-sans dark:bg-black">
      <main className="flex w-full max-w-2xl flex-col gap-10">
        <div className="flex flex-col gap-3 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Resources
          </h1>
          <p className="text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
            This is a collection of documentaries, books, podcasts, websites,
            social media, and other resources to help you break paradigms and
            understand why veganism isn&apos;t just urgent — it&apos;s the
            most important thing we can do, and still just the bare minimum.
          </p>
          <p className="text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
            We also recommend reading the{" "}
            <Link
              href="/faq"
              className="font-medium text-emerald-700 underline hover:no-underline dark:text-emerald-500"
            >
              FAQ
            </Link>{" "}
            (frequently asked questions) and the{" "}
            <Link
              href="/fuq"
              className="font-medium text-emerald-700 underline hover:no-underline dark:text-emerald-500"
            >
              FUQ
            </Link>{" "}
            (frequently unasked questions).
          </p>
          <p className="text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
            Are we missing a resource, or want to see something here?{" "}
            <Link
              href="/contact"
              className="font-medium text-emerald-700 underline hover:no-underline dark:text-emerald-500"
            >
              Send us a message
            </Link>
            .
          </p>
        </div>

        {featured.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-500">
              Editor&apos;s Picks
            </h2>
            <div className="flex flex-col divide-y divide-emerald-100 rounded-xl border-2 border-emerald-600/30 bg-white dark:divide-emerald-950 dark:border-emerald-500/40 dark:bg-zinc-950">
              {featured.map((item) => (
                <EntryCard key={item.title} {...item} />
              ))}
            </div>
          </section>
        )}

        <div className="flex flex-col gap-8">
          {sections.map((section) => (
            <section key={section.section} className="flex flex-col gap-3">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-500">
                {section.section}
              </h2>
              <div className="flex flex-col divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-950">
                {section.items.map((item) => (
                  <EntryCard key={item.title} {...item} />
                ))}
              </div>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
