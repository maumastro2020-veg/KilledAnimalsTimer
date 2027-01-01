"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { QRCodeSVG } from "qrcode.react";
import { computeSpeciesBreakdown, computeTotalAnimalsKilled } from "@/lib/deathRates";
import { COMPARISON_EVENTS, computeComparisonMultiple } from "@/lib/comparisonEvents";
import { formatCount, formatElapsed, formatHeroAbbreviation, formatMultiple } from "@/lib/format";
import CollapsibleSection from "@/components/CollapsibleSection";
import InstallPrompt from "@/components/InstallPrompt";

const STORAGE_KEY = "kat_timer_state";
const TIMER_EVENT = "kat-timer-change";
const SITE_URL = "https://www.activevegan.org";

type TimerStatus = "idle" | "running" | "stopped";

type TimerState = {
  status: TimerStatus;
  startedAt: number | null;
  stoppedAt: number | null;
};

const IDLE_STATE: TimerState = { status: "idle", startedAt: null, stoppedAt: null };

function parseState(raw: string): TimerState {
  if (!raw) return IDLE_STATE;
  try {
    const parsed = JSON.parse(raw) as TimerState;
    if (parsed.status === "idle" || parsed.status === "running" || parsed.status === "stopped") {
      return parsed;
    }
    return IDLE_STATE;
  } catch {
    return IDLE_STATE;
  }
}

function saveState(state: TimerState) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  window.dispatchEvent(new Event(TIMER_EVENT));
}

// Timer state lives in localStorage, not React state, so it's read fresh on every
// subscription notification instead of trusted from an in-memory counter.
function subscribeToStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(TIMER_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(TIMER_EVENT, callback);
  };
}

function getStorageSnapshot() {
  return window.localStorage.getItem(STORAGE_KEY) ?? "";
}

function getServerStorageSnapshot() {
  return "";
}

function useTimerState(): TimerState {
  const raw = useSyncExternalStore(subscribeToStorage, getStorageSnapshot, getServerStorageSnapshot);
  return useMemo(() => parseState(raw), [raw]);
}

// Elapsed time is always Date.now() - startedAt, recomputed on every tick/visibility
// change, never an incrementing counter — so it stays correct across screen lock.
//
// This is plain state-in-an-effect, not useSyncExternalStore: Date.now() can
// legitimately return a different value on two calls microseconds apart, which
// breaks useSyncExternalStore's requirement that getSnapshot() be idempotent
// absent an actual store change. On a slower device, that gap between React's
// render-time read and its post-commit re-check is enough to hit it, and React
// interprets the mismatch as a runaway update loop — crashing with "Maximum
// update depth exceeded" (this was hit on real hardware, never in dev testing,
// which runs fast enough that the two reads almost always land in the same ms).
function useClock(active: boolean): number {
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [active]);

  return now;
}

// Matches Tailwind's `lg` breakpoint. Layout is all CSS; this only picks
// between the two versions of the results screen's "More information" panel.
const DESKTOP_QUERY = "(min-width: 1024px)";

function subscribeToDesktop(callback: () => void) {
  const query = window.matchMedia(DESKTOP_QUERY);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

function useIsDesktop(): boolean {
  return useSyncExternalStore(
    subscribeToDesktop,
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => false,
  );
}

// The hero is usually 1-3 characters ("8", "88", "106", "1.2"), and 4 or more
// only past 10 billion ("10.2"), so sizing keys off character count rather
// than measuring rendered width. The vw coefficients are tuned against the
// max-w-sm (384px) content column, not the full viewport, so the digits stay
// dominant on mobile without overrunning the column once the viewport grows.
function heroDigitsFontSize(digitCount: number): string {
  if (digitCount <= 1) return "clamp(80px, 50vw, 220px)";
  if (digitCount === 2) return "clamp(72px, 46vw, 200px)";
  if (digitCount === 3) return "clamp(56px, 32vw, 136px)";
  return "clamp(44px, 25vw, 106px)";
}

// From `lg` up the hero fills the left column instead, capped by viewport
// height so the whole result fits on one screen.
function heroDesktopFontSize(digitCount: number): string {
  if (digitCount <= 2) return "clamp(140px, min(29vw, 48vh), 560px)";
  if (digitCount === 3) return "clamp(110px, min(21vw, 48vh), 440px)";
  return "clamp(90px, min(16vw, 48vh), 340px)";
}

function heroUnitFontSize(digitCount: number): string {
  if (digitCount <= 1) return "clamp(22px, 14vw, 60px)";
  if (digitCount === 2) return "clamp(20px, 12vw, 54px)";
  return "clamp(16px, 9vw, 38px)";
}

const SECTION_HEADING =
  "border-b-[1.5px] border-zinc-950 pb-2 text-xs font-bold uppercase tracking-wide text-zinc-950 dark:border-zinc-50 dark:text-zinc-50";

// The share strip at the bottom uses plain titles on desktop, no rule.
const SHARE_HEADING = `${SECTION_HEADING} lg:border-b-0 lg:pb-0 lg:text-xl lg:leading-[26px] lg:normal-case lg:tracking-normal`;

const DESKTOP_COLUMNS = "lg:grid lg:grid-cols-[1.2fr_1fr] lg:gap-x-[clamp(40px,5vw,80px)]";

const DETAILS_HEADING = "mb-2.5 text-[15px] font-bold leading-5 text-zinc-950 dark:text-zinc-50";

const ROUNDED_DISPLAY_FONT = "ui-rounded, 'SF Pro Rounded', 'Segoe UI', -apple-system, sans-serif";

// "00:00" (5 chars) fits comfortably inside the ring; once hours kick in
// ("00:00:00", 8 chars) the clock needs to shrink to keep clear of the border.
function ringClockFontSize(formatted: string): string {
  return formatted.length > 5 ? "clamp(28px, 9vw, 40px)" : "clamp(32px, 11vw, 52px)";
}

export default function Timer() {
  const state = useTimerState();
  const now = useClock(state.status === "running");

  const handleStart = useCallback(() => {
    saveState({ status: "running", startedAt: Date.now(), stoppedAt: null });
  }, []);

  const handleStop = useCallback(() => {
    saveState({ ...state, status: "stopped", stoppedAt: Date.now() });
  }, [state]);

  const isDesktop = useIsDesktop();
  const [moreOpen, setMoreOpen] = useState(false);

  const elapsedMs =
    state.status === "running" && state.startedAt !== null
      ? now - state.startedAt
      : state.status === "stopped" && state.startedAt !== null && state.stoppedAt !== null
        ? state.stoppedAt - state.startedAt
        : 0;

  const [emailInput, setEmailInput] = useState("");
  const [emailStatus, setEmailStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [emailError, setEmailError] = useState<string | null>(null);

  const handleReset = useCallback(() => {
    saveState(IDLE_STATE);
    setMoreOpen(false);
    setEmailInput("");
    setEmailStatus("idle");
    setEmailError(null);
  }, []);

  const handleEmailSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setEmailStatus("sending");
      setEmailError(null);
      try {
        const res = await fetch("/api/capture-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: emailInput, elapsedMs }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}) as { error?: string });
          throw new Error(data.error ?? "Couldn't send the email");
        }
        setEmailStatus("sent");
      } catch (err) {
        setEmailStatus("error");
        setEmailError(err instanceof Error ? err.message : "Couldn't send the email");
      }
    },
    [emailInput, elapsedMs],
  );

  const totalAnimals = useMemo(() => computeTotalAnimalsKilled(elapsedMs), [elapsedMs]);
  const breakdown = useMemo(() => computeSpeciesBreakdown(elapsedMs), [elapsedMs]);

  const heroAbbrev = useMemo(() => formatHeroAbbreviation(totalAnimals), [totalAnimals]);
  const heroDigitCount = heroAbbrev.digits.length;

  const allFishCount = useMemo(
    () => breakdown.filter((e) => e.species.category === "aquatic").reduce((sum, e) => sum + e.count, 0),
    [breakdown],
  );
  const chickenCount = breakdown.find((e) => e.species.id === "chickens")?.count ?? 0;
  const pigCount = breakdown.find((e) => e.species.id === "pigs")?.count ?? 0;
  const cattleCount = breakdown.find((e) => e.species.id === "cattle")?.count ?? 0;

  const covidEvent = COMPARISON_EVENTS.find((e) => e.id === "covid19");
  const wwiiEvent = COMPARISON_EVENTS.find((e) => e.id === "wwii");

  const summaryItems = [
    { value: formatCount(allFishCount), label: "All fish" },
    { value: formatCount(chickenCount), label: "Chickens" },
    { value: formatCount(pigCount), label: "Pigs" },
    { value: formatCount(cattleCount), label: "Cattle (cows)" },
    ...(covidEvent
      ? [
          {
            value: `${formatMultiple(computeComparisonMultiple(totalAnimals, covidEvent))}×`,
            label: `The death toll of ${covidEvent.label} (${covidEvent.yearRange})`,
          },
        ]
      : []),
    ...(wwiiEvent
      ? [
          {
            value: `${formatMultiple(computeComparisonMultiple(totalAnimals, wwiiEvent))}×`,
            label: `The death toll of ${wwiiEvent.label} (${wwiiEvent.yearRange})`,
          },
        ]
      : []),
  ];

  const speciesDetails = (
    <>
      <ul className="flex w-full flex-col lg:grid lg:grid-flow-col lg:grid-cols-2 lg:grid-rows-6 lg:gap-x-5 xl:gap-x-8">
        {breakdown.map(({ species, count }) => (
          <li
            key={species.id}
            className="flex items-center justify-between border-b border-zinc-200 py-2 text-sm lg:pt-1 lg:pb-[5px] lg:text-[13px] lg:leading-5 lg:whitespace-nowrap xl:text-sm dark:border-zinc-800"
          >
            <span className="text-zinc-700 dark:text-zinc-300">{species.label}</span>
            <span className="font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
              {formatCount(count)}
            </span>
          </li>
        ))}
      </ul>

      <p className="mt-3 text-xs leading-relaxed text-zinc-400 lg:mt-2.5 lg:leading-4 lg:text-zinc-500 dark:text-zinc-600 lg:dark:text-zinc-400">
        Estimated from global annual slaughter figures (FAOSTAT and
        fishcount.org.uk), spread evenly across this conversation&apos;s
        duration, not deaths caused by the conversation itself.
      </p>
    </>
  );

  const scaleDetails = (
    <div className="flex w-full flex-col gap-3 lg:gap-3.5">
      <p className="text-xs text-zinc-500 italic lg:text-[13px] lg:leading-[18px] dark:text-zinc-400">
        For scale, not a comparison of suffering. These are among
        history&apos;s deadliest events.
      </p>
      <ul className="flex w-full flex-col lg:grid lg:grid-cols-3 lg:gap-x-5">
        {COMPARISON_EVENTS.map((event) => (
          <li
            key={event.id}
            className="border-b border-zinc-200 py-2.5 text-sm lg:border-b-0 lg:py-0 dark:border-zinc-800"
          >
            <span className="font-bold tabular-nums text-zinc-950 lg:block lg:text-[22px] lg:leading-[26px] dark:text-zinc-50">
              {formatMultiple(computeComparisonMultiple(totalAnimals, event))}×
            </span>{" "}
            <span className="text-zinc-700 lg:mt-0.5 lg:block lg:text-[13px] lg:leading-[18px] dark:text-zinc-300">
              the death toll of {event.label} ({event.yearRange})
            </span>
            <div className="mt-0.5 text-xs text-zinc-400 lg:mt-1.5 lg:text-zinc-500 dark:text-zinc-600 lg:dark:text-zinc-400">
              {event.source}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );

  const isStopped = state.status === "stopped";

  return (
    <div
      className={`flex flex-1 flex-col items-center bg-zinc-50 px-6 py-10 font-sans dark:bg-black ${
        isStopped ? "lg:p-0" : ""
      }`}
    >
      <main
        className={`flex w-full max-w-sm flex-1 flex-col ${
          isStopped ? "lg:max-w-[1680px] lg:px-[clamp(20px,3.4vw,48px)]" : ""
        }`}
      >
        {state.status !== "stopped" && (
          <div className="w-full text-left">
            <h1 className="text-lg font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              Timer Calculator
            </h1>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">Time elapsed</p>
          </div>
        )}

        {state.status !== "stopped" && (
          <div className="flex w-full flex-1 flex-col items-center justify-center">
            <button
              type="button"
              onClick={state.status === "idle" ? handleStart : handleStop}
              className={`flex aspect-square w-[70%] max-w-xs flex-col items-center justify-center gap-2 rounded-full border-2 border-zinc-950 bg-transparent transition-colors dark:border-zinc-50 ${
                state.status === "idle"
                  ? "hover:border-emerald-600 dark:hover:border-emerald-500"
                  : "hover:border-red-600 dark:hover:border-red-500"
              }`}
            >
              <span
                className="tabular-nums font-extrabold tracking-tight text-zinc-950 dark:text-zinc-50"
                style={{ fontFamily: ROUNDED_DISPLAY_FONT, fontSize: ringClockFontSize(formatElapsed(elapsedMs)) }}
                aria-live="polite"
              >
                {formatElapsed(elapsedMs)}
              </span>
              <span
                className={`text-sm font-bold tracking-widest uppercase ${
                  state.status === "idle"
                    ? "text-emerald-600 dark:text-emerald-500"
                    : "text-red-600 dark:text-red-500"
                }`}
              >
                {state.status === "idle" ? "Start" : "Stop"}
              </span>
            </button>

            <div className={state.status === "idle" ? "mt-8" : "mt-8 invisible"}>
              <InstallPrompt />
            </div>
          </div>
        )}

        {isStopped && (
          <div className="flex w-full flex-col items-start gap-8 text-left lg:items-stretch lg:gap-0">
            {/* Sized to what's left of the first screen after the nav, the closed
                panel and the share strip (298px), instead of flexing, so opening
                the panel never resizes the number. */}
            <div className={`flex w-full flex-col gap-8 lg:min-h-[calc(100svh-298px)] lg:pt-8 lg:pb-7 ${DESKTOP_COLUMNS}`}>
              <section
                aria-label="Result"
                className="flex min-w-0 flex-col items-start gap-8 lg:justify-between lg:gap-7"
              >
                <div className="flex flex-col items-start lg:gap-1">
                  <span className="text-lg font-bold tabular-nums text-zinc-950 lg:text-[28px] lg:leading-[1.15] dark:text-zinc-50">
                    {formatElapsed(elapsedMs)}
                  </span>
                  <span className="text-sm text-zinc-500 lg:text-base dark:text-zinc-400">
                    Time elapsed
                  </span>
                </div>

                {/* On desktop this wrapper dissolves, so the hero and the exact
                    figure become separate items spread down the column. */}
                <div className="flex w-full flex-col items-start lg:contents">
                  <h1
                    className="flex items-start font-[family-name:var(--hero-font)] font-extrabold leading-[0.82] text-zinc-950 tabular-nums lg:-ml-[0.03em] lg:font-sans lg:text-[length:var(--hero-desktop)] lg:font-bold lg:leading-[0.8] lg:proportional-nums dark:text-zinc-50"
                    style={
                      {
                        "--hero-font": ROUNDED_DISPLAY_FONT,
                        "--hero-digits": heroDigitsFontSize(heroDigitCount),
                        "--hero-unit": heroUnitFontSize(heroDigitCount),
                        "--hero-desktop": heroDesktopFontSize(heroDigitCount),
                      } as React.CSSProperties
                    }
                  >
                    <span className="text-[length:var(--hero-digits)] tracking-tight lg:text-[length:inherit] lg:tracking-[-0.015em]">
                      {heroAbbrev.digits}
                    </span>
                    {heroAbbrev.unit && (
                      <span className="mt-2 ml-0.5 text-[length:var(--hero-unit)] leading-normal lg:mt-0 lg:ml-[0.18em] lg:text-[0.29em] lg:leading-[0.9]">
                        {heroAbbrev.unit}
                      </span>
                    )}
                  </h1>

                  <div className="mt-4 flex flex-col items-start lg:mt-0 lg:gap-1.5">
                    <span className="text-lg font-bold tabular-nums text-zinc-950 lg:text-[32px] lg:leading-[1.15] dark:text-zinc-50">
                      ≈{formatCount(totalAnimals)}
                    </span>
                    <span className="text-sm text-zinc-500 lg:text-lg lg:leading-normal dark:text-zinc-400">
                      Animals killed worldwide, same duration
                    </span>
                  </div>
                </div>
              </section>

              <section className="flex w-full min-w-0 flex-col lg:self-end">
                <h2 className={`${SECTION_HEADING} lg:text-[13px]`}>Summary</h2>
                <div className="mt-4 grid w-full grid-cols-2 gap-x-4 gap-y-5 lg:grid-cols-3 lg:gap-x-5">
                  {summaryItems.map((item) => (
                    <div key={item.label}>
                      <p
                        className={`text-xl font-bold tabular-nums text-zinc-950 lg:leading-[1.2] lg:tracking-[-0.02em] dark:text-zinc-50 ${
                          totalAnimals >= 1e9
                            ? "lg:text-[clamp(17px,1.6vw,26px)]"
                            : "lg:text-[clamp(20px,1.95vw,32px)]"
                        }`}
                      >
                        {item.value}
                      </p>
                      <p className="mt-1 text-xs leading-snug text-zinc-500 lg:text-[13px] dark:text-zinc-400">
                        {item.label}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* Mobile keeps two separate menus. Desktop opens both at once, side
                by side, from a single full-width toggle. */}
            {isDesktop ? (
              <section className="w-full border-t-[1.5px] border-zinc-950 dark:border-zinc-50">
                <h2>
                  <button
                    type="button"
                    onClick={() => setMoreOpen((v) => !v)}
                    aria-expanded={moreOpen}
                    className="flex h-[60px] w-full items-center justify-between text-left text-[13px] font-bold uppercase tracking-wide text-zinc-950 dark:text-zinc-50"
                  >
                    More information
                    <svg
                      viewBox="0 0 20 20"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                      className={`h-3.5 w-3.5 shrink-0 text-zinc-500 transition-transform dark:text-zinc-400 ${
                        moreOpen ? "rotate-180" : ""
                      }`}
                    >
                      <path d="M5 7.5L10 12.5L15 7.5" />
                    </svg>
                  </button>
                </h2>
                {moreOpen && (
                  <div className={`${DESKTOP_COLUMNS} pt-1 pb-7`}>
                    <div className="min-w-0">
                      <h3 className={DETAILS_HEADING}>Killed animals</h3>
                      {speciesDetails}
                    </div>
                    <div className="min-w-0">
                      <h3 className={DETAILS_HEADING}>The scale of numbers</h3>
                      {scaleDetails}
                    </div>
                  </div>
                )}
              </section>
            ) : (
              <section className="flex w-full flex-col">
                <h2 className={SECTION_HEADING}>More information</h2>
                <div className="flex w-full flex-col [&>section:first-child]:border-t-0">
                  <CollapsibleSection title="Killed animals">{speciesDetails}</CollapsibleSection>
                  <CollapsibleSection title="The scale of numbers">{scaleDetails}</CollapsibleSection>
                </div>
              </section>
            )}

            <section
              aria-label="Share"
              className={`flex w-full flex-col gap-8 lg:items-center lg:border-t-[1.5px] lg:border-zinc-950 lg:py-[22px] lg:dark:border-zinc-50 ${DESKTOP_COLUMNS}`}
            >
              <div className="flex w-full min-w-0 flex-col">
                <h2 className={SHARE_HEADING}>Send them this</h2>
                {emailStatus === "sent" ? (
                  <p className="mt-3 text-sm text-zinc-600 lg:mt-1 lg:text-[15px] dark:text-zinc-400">
                    Sent — check your inbox for the full breakdown and where to learn more.
                  </p>
                ) : (
                  <>
                    <p className="mt-3 text-xs leading-relaxed text-zinc-500 lg:mt-1 lg:text-[15px] lg:leading-[21px] dark:text-zinc-400">
                      Get their email and we&apos;ll send the full breakdown, plus where to
                      learn more.
                    </p>
                    <form
                      onSubmit={handleEmailSubmit}
                      className="mt-3 flex w-full gap-2 lg:mt-3.5 lg:max-w-[520px]"
                    >
                      <input
                        type="email"
                        required
                        aria-label="Their email"
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        placeholder="their@email.com"
                        disabled={emailStatus === "sending"}
                        className="w-full min-w-0 rounded-full border border-zinc-300 bg-transparent px-4 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-emerald-600 focus:outline-none lg:h-12 lg:border-zinc-400 lg:px-5 lg:py-0 lg:text-base lg:placeholder:text-zinc-500 dark:border-zinc-700 dark:text-zinc-50 lg:dark:border-zinc-500 lg:dark:placeholder:text-zinc-400"
                      />
                      <button
                        type="submit"
                        disabled={emailStatus === "sending"}
                        className="shrink-0 rounded-full bg-[#007a55] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60 lg:h-12 lg:px-[26px] lg:py-0 lg:text-base"
                      >
                        {emailStatus === "sending" ? "Sending…" : "Send"}
                      </button>
                    </form>
                    {emailStatus === "error" && (
                      <p className="mt-2 text-xs text-red-600 dark:text-red-500">{emailError}</p>
                    )}
                  </>
                )}
              </div>

              {/* On desktop the inner wrappers dissolve into one grid: QR, then
                  title and link, then the button (under the link until xl). */}
              <div className="flex w-full min-w-0 flex-col gap-8 lg:grid lg:grid-cols-[132px_minmax(0,1fr)] lg:gap-x-5 lg:gap-y-0 xl:grid-cols-[132px_minmax(0,1fr)_auto]">
                <div className="flex w-full flex-col lg:contents">
                  <h2 className={`${SHARE_HEADING} lg:col-start-2 lg:row-start-1 lg:self-end`}>
                    Give them the link
                  </h2>
                  <div className="mt-4 flex flex-col items-center gap-3 lg:contents">
                    <div className="rounded-xl bg-white p-3 lg:col-start-1 lg:row-span-3 lg:row-start-1 lg:size-[132px] xl:row-span-2 lg:rounded-lg lg:p-2">
                      <QRCodeSVG
                        value={SITE_URL}
                        size={140}
                        title="QR code to www.activevegan.org"
                        className="lg:size-full"
                      />
                    </div>
                    <p className="text-center text-xs text-zinc-500 lg:col-start-2 lg:row-start-2 lg:mt-1 lg:text-left lg:text-[15px] lg:leading-[21px] dark:text-zinc-400">
                      Let them scan it:{" "}
                      <a
                        href={SITE_URL}
                        className="hover:underline lg:block lg:font-medium lg:text-zinc-950 lg:dark:text-zinc-50"
                      >
                        {SITE_URL.replace("https://", "")}
                      </a>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleReset}
                  className="w-full rounded-full bg-zinc-950 px-6 py-3 text-center lg:col-start-2 lg:row-start-3 lg:mt-2.5 lg:justify-self-start xl:col-start-3 xl:row-span-2 xl:row-start-1 xl:mt-0 xl:self-center text-base font-medium text-white transition-colors hover:bg-zinc-800 lg:h-12 lg:w-auto lg:border lg:border-zinc-400 lg:bg-transparent lg:px-[22px] lg:py-0 lg:text-[15px] lg:font-semibold lg:text-zinc-950 lg:hover:bg-zinc-100 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 lg:dark:border-zinc-500 lg:dark:bg-transparent lg:dark:text-zinc-50 lg:dark:hover:bg-zinc-900"
                >
                  New conversation
                </button>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
