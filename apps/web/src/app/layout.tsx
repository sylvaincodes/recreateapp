import type { Metadata } from "next";
import Head from "next/head";
import { Geist, Geist_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
});

const APP_URL =
  (typeof process.env.NEXT_PUBLIC_APP_URL === "string"
    ? process.env.NEXT_PUBLIC_APP_URL
    : undefined) ?? "http://localhost:3000"

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: {
    template: "%s | Recreate",
    default: "Recreate - AI Video Generation",
  },
  description:
    "Turn your footage into cinematic AI video. Pick a template, add your assets, and recreate with AI-powered fusion, motion, effects, and upscaling.",
  keywords: [
    "AI video generation",
    "template recreation",
    "asset fusion",
    "cinematic AI video",
    "AI upscale",
    "Recreate",
  ],
  authors: [{ name: "Recreate" }],
  openGraph: {
    title: "Recreate - AI Video Generation",
    description:
      "Turn your footage into cinematic AI video. Pick a template, add your assets, and recreate with AI-powered fusion, motion, effects, and upscaling.",
    type: "website",
    url: APP_URL,
    siteName: "Recreate",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "Recreate - AI Video Generation",
    description:
      "Turn your footage into cinematic AI video. Pick a template, add your assets, and recreate with AI-powered fusion, motion, effects, and upscaling.",
    creator: "@recreate",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  alternates: {
    canonical: APP_URL,
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${spaceGrotesk.variable} h-full`}
    >
      <body className="flex min-h-full flex-col bg-base text-foreground font-sans">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-black"
        >
          Skip to content
        </a>
        <main id="main" className="flex-1">
          <Head>
            <link rel="manifest" href="/manifest.json" crossOrigin="anonymous" />
          </Head>
          {children}
        </main>
      </body>
    </html>
  );
}
