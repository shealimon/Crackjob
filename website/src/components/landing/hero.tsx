import { AppDownloadLink } from "@/components/app-download-link";
import { WindowsIcon } from "@/components/landing/icons";

function SparkIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="currentColor" aria-hidden>
      <path d="M8 0.8c.35 2.9 1.55 4.35 4.45 4.7-2.9.35-4.1 1.8-4.45 4.7-.35-2.9-1.55-4.35-4.45-4.7 2.9-.35 4.1-1.8 4.45-4.7Z" />
    </svg>
  );
}

export function Hero() {
  return (
    <section className="hero-stage relative flex min-h-[72svh] flex-1 flex-col md:min-h-[76svh]">
      <div className="relative z-10 mx-auto flex min-h-[72svh] w-full max-w-5xl flex-1 flex-col items-center justify-center px-5 pb-14 pt-28 text-center md:min-h-[76svh] md:px-8 md:pb-16 md:pt-32">
        <p className="hero-enter hero-enter-1 inline-flex max-w-full items-center gap-2 rounded-full border border-white/12 bg-white/[0.03] px-4 py-2.5 text-[13px] font-medium leading-none text-white/75 sm:text-[14px]">
          <SparkIcon className="size-3.5 shrink-0 text-[#d4b896]" />
          <span className="text-pretty sm:whitespace-nowrap">
            Desktop app for live interviews — undetectable on every round
          </span>
        </p>

        <h1 className="hero-enter hero-enter-2 mt-10 flex w-full min-w-0 flex-col items-center gap-4 text-white">
          <span
            className="inline-flex max-w-[calc(100vw-2.5rem)] shrink-0 flex-nowrap items-baseline justify-center gap-[0.2em] font-robotic text-[clamp(1.125rem,8.8vw,2.55rem)] font-[800] leading-none tracking-[0.02em] text-white sm:max-w-none sm:gap-[0.3em] sm:text-[clamp(1.85rem,7.5vw,4.75rem)] sm:tracking-[0.04em] md:text-[clamp(2.75rem,8.5vw,6rem)] lg:text-[clamp(3.1rem,9.2vw,7.1rem)] lg:tracking-[0.05em]"
            style={{ fontVariationSettings: '"ROND" 100, "wght" 800' }}
          >
            <span className="shrink-0">Super</span>
            <span className="shrink-0">Intelligence</span>
          </span>
          <span className="text-[clamp(3.25rem,10vw,7.5rem)] leading-[1.02]">
            <span className="font-serif italic font-normal tracking-[-0.03em]">Solve.</span>{" "}
            <span className="font-display font-bold tracking-[-0.05em]">Crack.</span>
          </span>
        </h1>

        <p className="hero-enter hero-enter-3 mt-6 max-w-xl text-[17px] leading-8 text-white/72 md:text-[19px] md:leading-9">
          Real-time answers for every interview question — invisible on Zoom, Meet, Teams, and screen
          share.
        </p>

        <div className="hero-enter hero-enter-4 mt-9 flex flex-wrap items-center justify-center gap-3">
          <AppDownloadLink className="btn-meet inline-flex h-14 items-center gap-2 rounded-full px-8 text-[16px] font-semibold transition hover:scale-[1.02] active:scale-[0.98]">
            <WindowsIcon className="size-4" />
            Download for Windows
          </AppDownloadLink>
        </div>

        <p className="hero-enter hero-enter-5 mt-8 inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-white/55">
          <svg viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
            <rect x="2.5" y="6" width="19" height="12" rx="2" />
            <path d="M2.5 10h19" />
            <path d="M6 14h4" strokeLinecap="round" />
            <path d="M4 20L20 4" strokeLinecap="round" />
          </svg>
          No credit card needed
        </p>
      </div>
    </section>
  );
}
