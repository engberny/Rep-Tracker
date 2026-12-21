import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";

import { AuthNav } from "@/components/auth-nav";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "Rep Tracker", template: "%s · Rep Tracker" },
  description:
    "Research your elected officials: how they vote, the bills they sponsor, and who funds their campaigns.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <header className="border-b border-black/10 dark:border-white/15">
          <nav className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
            <Link href="/" className="text-lg font-semibold">
              Rep Tracker
            </Link>
            <Link href="/find" className="hover:underline">
              Find my officials
            </Link>
            <Link href="/search" className="hover:underline">
              Search
            </Link>
            <div className="ml-auto">
              <Suspense fallback={null}>
                <AuthNav />
              </Suspense>
            </div>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</main>
        <footer className="border-t border-black/10 px-4 py-6 text-center text-sm text-black/60 dark:border-white/15 dark:text-white/60">
          Data from Congress.gov, the U.S. House and Senate, the FEC, Voteview and the
          unitedstates project. We never store your address.
        </footer>
      </body>
    </html>
  );
}
