import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/AppShell";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "SolTrail — Trailing Solana. Mapping every hop. Proving every claim.",
  description:
    "Local-first Solana wallet investigation and transaction evidence workstation. Trailing Solana. Mapping every hop. Proving every claim.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable} dark`}>
      <body className="min-h-screen bg-[#08090B] text-[#F4F5F7] antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
