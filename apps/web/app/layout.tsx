import type { Metadata, Viewport } from "next";
import "@/styles/legacy-main.css";
import "@/styles/legacy-library.css";
import "./globals.css";
import "@/styles/profile.css";
import "@/styles/study.css";
import { AppShell } from "@/components/app-shell";
import { StudyProvider } from "@/components/study-provider";
import { APP_ORIGIN } from "@/lib/site-url";
export const metadata: Metadata = {
  applicationName: "ScoreLeaf",
  metadataBase: new URL(APP_ORIGIN),
  title: { default: "ScoreLeaf", template: "%s · ScoreLeaf" },
  description:
    "TOEIC practice for your next opportunity. Original questions, listening, spaced review and a personal study plan.",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = {
  themeColor: "#174f46",
  width: "device-width",
  initialScale: 1,
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <StudyProvider>
          <AppShell>{children}</AppShell>
        </StudyProvider>
      </body>
    </html>
  );
}
