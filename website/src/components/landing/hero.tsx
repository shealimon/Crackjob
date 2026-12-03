import { GeistSans } from "geist/font/sans";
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
    <section className="hero-stage relative flex flex-col items-center justify-center pb-14 pt-[80px] text-white md:pb-16 md:pt-[120px] lg:pt-[142px]">
      <div className="relative z-10 mx-auto flex w-full max-w-[1012px] flex-col items-center gap-[24px] px-6 text-center md:px-8">
        <p className="hero-enter hero-enter-1 inline-flex max-w-full items-center gap-[5px] rounded-full border border-white/12 bg-white/[0.03] py-[4px] pl-[4px] pr-[8px] font-mono text-[10px] uppercase leading-none tracking-[-0.01em] text-white/70 md:gap-[7px] md:py-[6px] md:pl-[6px] md:pr-[12px] md:text-[12px]">
          <span className="grid size-[14px] shrink-0 place-items-center rounded-full bg-[#EFC83A]/15 md:size-[18px]">
            <SparkIcon className="size-2.5 shrink-0 text-[#EFC83A]" />
          </span>
          <span className="text-pretty sm:whitespace-nowrap">
            Desktop app for live interviews — undetectable on every round
          </span>
        </p>

        <h1
          className={`${GeistSans.className} hero-enter hero-enter-2 w-full text-center text-[47px] font-semibold capitalize leading-[55px] tracking-[-0.04em] text-white md:text-[52px] md:leading-[56px] lg:text-[85px] lg:leading-[90px]`}
        >
          The No<span className="text-[#EFC83A]">.</span> 1 Undetectable AI For Interviews
        </h1>

        <p
          className={`${GeistSans.className} hero-enter hero-enter-3 max-w-[481px] text-[13px] font-medium leading-[24px] text-white/70 md:text-[14px]`}
        >
          Real-time answers for every interview question — invisible on Zoom, Meet, Teams, and screen
          share.
        </p>

        <div className="hero-enter hero-enter-4 flex flex-wrap items-center justify-center gap-[12px]">
          <AppDownloadLink className="btn-meet group inline-flex h-[46px] items-center gap-[8px] rounded-full py-[4px] pl-[4px] pr-[18px] text-[14px] font-semibold transition hover:scale-[1.02] active:scale-[0.98]">
            <span className="grid size-[38px] shrink-0 place-items-center rounded-full bg-[#121212] text-white">
              <WindowsIcon className="size-[14px]" />
            </span>
            <span>Download for Windows</span>
          </AppDownloadLink>
        </div>

        <p className="hero-enter hero-enter-5 inline-flex items-center gap-[8px] font-mono text-[12px] uppercase tracking-[0.05em] text-white/70">
          <svg viewBox="0 0 24 24" className="size-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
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
