import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "Kisan AI",
  description:
    "An independent assistant for understanding Indian agricultural schemes. Not an official government service.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-white font-sans text-neutral-900 antialiased dark:bg-neutral-950 dark:text-neutral-100">
        {children}
      </body>
    </html>
  );
}
