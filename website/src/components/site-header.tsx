"use client";

import { GeistSans } from "geist/font/sans";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BrandMark } from "@/components/brand-mark";
import { NAV_LINKS } from "@/components/landing/data";

function navLinkActive(pathname: string, href: string) {
  if (href.includes("#")) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteHeader({ tone = "dark" }: { tone?: "dark" | "light" }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const light = tone === "light";

  // Close after navigation — never unmount Link on click (cancels App Router push).
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (light) return;
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [light]);

  const navLinkClass = (active: boolean) => {
    if (light) {
      return active ? "text-black" : "text-black/55 hover:text-black";
    }
    return `${GeistSans.className} text-[13px] font-medium leading-[17px] transition ${
      active ? "text-white" : "text-white/70 hover:text-white/90"
    }`;
  };

  return (
    <header
      className={
        light
          ? "sticky top-0 z-50 border-b border-black/8 bg-[#f7f7f8]"
          : "fixed inset-x-0 top-0 z-50 px-4 transition-all duration-300 xl:px-0"
      }
    >
      <div
        className={
          light
            ? "mx-auto flex h-[84px] w-full max-w-6xl items-center justify-between gap-4 px-5 md:px-8"
            : `relative mx-auto flex h-[54px] w-full max-w-[1112px] items-center justify-between rounded-2xl border py-2 transition-all duration-300 ${
                scrolled
                  ? "mt-3 border-white/12 bg-[#120d0a]/92 px-4 shadow-[0_12px_36px_rgba(0,0,0,0.6)] backdrop-blur-xl"
                  : "mt-6 border-transparent bg-transparent px-2 xl:px-0"
              }`
        }
      >
        <Link
          href="/"
          className={`relative z-[60] flex shrink-0 items-center gap-2 transition-colors ${
            light ? "dash-brand text-black" : "text-white hover:text-white/80"
          }`}
        >
          <BrandMark />
        </Link>

        <nav
          className={
            light
              ? "absolute left-1/2 top-1/2 hidden -translate-x-1/2 -translate-y-1/2 items-center gap-6 lg:flex"
              : `${GeistSans.className} absolute inset-0 hidden items-center justify-center gap-6 xl:flex`
          }
        >
          {NAV_LINKS.map((link) => {
            const active = navLinkActive(pathname, link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`relative z-20 inline-flex items-center gap-1.5 whitespace-nowrap transition ${
                  light
                    ? `font-display text-[15px] font-medium tracking-[-0.01em] ${navLinkClass(active)}`
                    : navLinkClass(active)
                }`}
              >
                {link.label}
                {"badge" in link && link.badge ? (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                      light ? "bg-black/8 text-black/70" : "bg-white/15 text-white/90"
                    }`}
                  >
                    {link.badge}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className={`relative z-[60] hidden items-center ${light ? "gap-5 lg:flex" : "gap-2 xl:flex"}`}>
          <Link
            href="/login"
            className={
              light
                ? "font-display text-[16px] font-medium tracking-[-0.01em] text-black/55 transition hover:text-black"
                : `${GeistSans.className} px-4 py-2.5 text-[13px] font-semibold leading-[17px] text-white/70 transition hover:text-white`
            }
          >
            Login
          </Link>
          <Link
            href="/signup"
            className={
              light
                ? "inline-flex h-10 items-center rounded-full bg-black px-5 font-display text-[14px] font-semibold tracking-[-0.01em] text-white transition hover:bg-black/85"
                : `${GeistSans.className} inline-flex h-[38px] items-center rounded-full bg-white px-5 text-[13px] font-semibold text-[#0b0705] transition hover:bg-[#eaeaeb]`
            }
          >
            Signup
          </Link>
        </div>

        <button
          type="button"
          className={`relative z-[60] grid size-10 place-items-center rounded-full ${light ? "lg:hidden" : "xl:hidden"} ${
            light
              ? "border border-black/10 bg-white text-black"
              : "border border-white/15 bg-white/5 text-foreground"
          }`}
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((value) => !value)}
        >
          <span className="sr-only">Menu</span>
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8">
            {open ? (
              <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
            ) : (
              <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
            )}
          </svg>
        </button>
      </div>

      {open ? (
        <div
          className={`border-t px-5 py-4 ${light ? "border-black/8 bg-white lg:hidden" : "mt-2 rounded-2xl border border-white/12 bg-[#140e0a]/95 backdrop-blur-xl xl:hidden"}`}
        >
          <div className="mx-auto flex max-w-6xl flex-col gap-1 font-display text-[17px] font-medium tracking-[-0.01em]">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-2.5 ${
                  light
                    ? "text-black/70 hover:bg-black/[0.04] hover:text-black"
                    : "text-white/75 hover:bg-white/5 hover:text-white"
                }`}
              >
                {link.label}
                {"badge" in link && link.badge ? (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                      light ? "bg-black/8 text-black/70" : "bg-white/15 text-white/90"
                    }`}
                  >
                    {link.badge}
                  </span>
                ) : null}
              </Link>
            ))}
            <Link
              href="/login"
              className={`rounded-lg px-2 py-2.5 ${
                light
                  ? "text-black/70 hover:bg-black/[0.04] hover:text-black"
                  : "text-white/75 hover:bg-white/5 hover:text-white"
              }`}
            >
              Login
            </Link>
            <Link
              href="/signup"
              className={`mt-2 inline-flex h-11 items-center justify-center rounded-full text-[15px] font-semibold ${
                light ? "bg-black text-white" : "bg-white text-[#0b0705]"
              }`}
            >
              Signup
            </Link>
          </div>
        </div>
      ) : null}
    </header>
  );
}
