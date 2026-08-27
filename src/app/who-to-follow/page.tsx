import type { Metadata } from "next";
import { getWhoToFollowGroups } from "@/lib/notion";
import { EntryCard } from "@/components/EntryCard";

export const metadata: Metadata = {
  title: "Who to Follow",
};

export const revalidate = 3600;

export default async function WhoToFollowPage() {
  const { featured, groups } = await getWhoToFollowGroups();

  return (
    <div className="flex flex-1 flex-col items-center bg-zinc-50 px-6 py-16 font-sans dark:bg-black">
      <main className="flex w-full max-w-2xl flex-col gap-10">
        <div className="flex flex-col gap-2 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Who to Follow
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            A personally curated list of activists, educators, and creators worth your feed.
          </p>
        </div>

        {featured.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-500">
              Editor&apos;s Picks
            </h2>
            <div className="flex flex-col divide-y divide-emerald-100 rounded-xl border-2 border-emerald-600/30 bg-white dark:divide-emerald-950 dark:border-emerald-500/40 dark:bg-zinc-950">
              {featured.map((person) => (
                <EntryCard key={person.title} {...person} />
              ))}
            </div>
          </section>
        )}

        <div className="flex flex-col gap-8">
          {groups.map((group) => (
            <section key={group.group} className="flex flex-col gap-3">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-500">
                {group.group}
              </h2>
              <div className="flex flex-col divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-950">
                {group.people.map((person) => (
                  <EntryCard key={person.title} {...person} />
                ))}
              </div>
            </section>
          ))}
        </div>

        <p className="text-center text-xs text-zinc-400 dark:text-zinc-600">
          This list keeps growing — check back for more.
        </p>
      </main>
    </div>
  );
}
