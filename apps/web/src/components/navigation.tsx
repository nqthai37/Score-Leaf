"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { navigation, pageLabel } from "@/lib/navigation";
const icons: Record<string, string> = {
  overview: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  plan: "M4 5h16v16H4zM8 2v6M16 2v6M4 11h16M8 15h3M8 18h6",
  practice: "M3 4q5-2 9 1 4-3 9-1v15q-5-2-9 1-4-3-9-1zM12 5v15",
  writing: "M15 5l4 4M4 20l5-1L21 7l-4-4L5 15zM13 21h8",
  speaking: "M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4M8 22h8",
  tests: "M5 4h14v18H5zM9 2h6v4H9zM8 11h8M8 15h8M8 18h5",
  vocabulary: "M4 3h16v19H4zM8 16l4-9 4 9M9 13h6M8 19h8",
  review: "M4 7V3M4 7h4M4 7a9 9 0 1 1-1 8M12 7v5l3 2",
  progress: "M3 3v18h19M8 17v-5M13 17V7M18 17V4",
};
export function Navigation() {
  const pathname = usePathname(),
    [open, setOpen] = useState(false),
    toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        toggle.current?.focus();
      }
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [open]);
  return (
    <>
      <button
        ref={toggle}
        type="button"
        id="mobile-menu"
        aria-controls="sidebar"
        aria-expanded={open}
        aria-label={open ? "Close navigation" : "Open navigation"}
        onClick={() => setOpen((value) => !value)}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" strokeWidth="2">
          <path d={open ? "M5 5l14 14M19 5 5 19" : "M2 5h20M2 12h20M2 19h20"} />
        </svg>
      </button>
      {open && (
        <button
          className="nav-backdrop"
          type="button"
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
        />
      )}
      <aside id="sidebar" className={open ? "open" : ""}>
        <Link
          className="brand"
          href="/dashboard"
          onClick={() => setOpen(false)}
        >
          <img
            className="brand-logo"
            src="/branding/scoreleaf-logo.png"
            width={40}
            height={40}
            alt=""
            aria-hidden="true"
          />
          Score<span>Leaf</span>
        </Link>
        <div className="workspace-label">Student portal</div>
        <nav aria-label="Main navigation">
          {navigation.map((item) => {
            const active =
              pathname === item.href ||
              (item.href === "/practice" && pathname.startsWith("/practice/"));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={active ? "active" : ""}
                aria-current={active ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d={icons[item.icon]} />
                </svg>
                {item.label}
              </Link>
            );
          })}
          <Link
            className={pathname.startsWith("/settings") ? "active" : ""}
            aria-current={pathname === "/settings" ? "page" : undefined}
            href="/settings"
            onClick={() => setOpen(false)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 7h5m4 0h9M3 17h10m4 0h4" />
              <circle cx="10" cy="7" r="2" />
              <circle cx="15" cy="17" r="2" />
            </svg>
            Study preferences
          </Link>
        </nav>
      </aside>
    </>
  );
}
export function Breadcrumb() {
  const pathname = usePathname();
  return (
    <div className="breadcrumb">
      <span>ScoreLeaf &nbsp; /</span>
      <b>{pageLabel(pathname)}</b>
    </div>
  );
}
