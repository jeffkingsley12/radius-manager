import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

import { ThemeProvider } from "@/components/theme-provider";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { CurrencyProvider } from "@/components/dashboard/currency-context";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Hotspot Billing · Uganda Mobile Money",
  description:
    "Multi-tenant WiFi hotspot billing platform with per-tenant SQLite isolation, RADIUS enforcement, and MTN/Airtel mobile-money voucher minting.",
  keywords: [
    "WiFi",
    "Hotspot",
    "Billing",
    "RADIUS",
    "Mobile Money",
    "MTN",
    "Airtel",
    "Uganda",
    "Multi-tenant",
  ],
  authors: [{ name: "Hotspot Billing" }],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <CurrencyProvider>
            <TooltipProvider delayDuration={200}>{children}</TooltipProvider>
          </CurrencyProvider>
          <Sonner richColors closeButton position="top-right" />
        </ThemeProvider>
      </body>
    </html>
  );
}
