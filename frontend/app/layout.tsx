import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://lucid-seven-pied.vercel.app";
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const OG_DESCRIPTION =
  "LUCID scores short-form video posts for psychological manipulation. Paste a caption or transcript and get a Scroll Trap Score across six research-grounded dimensions, computed by a fine-tuned model running in your browser.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "LUCID — See the engineering behind the scroll",
  description: OG_DESCRIPTION,
  icons: {
    icon: [
      { url: `${BASE_PATH}/favicon-32.png`, type: "image/png", sizes: "32x32" },
      { url: `${BASE_PATH}/icon-512.png`, type: "image/png", sizes: "512x512" },
    ],
    apple: [{ url: `${BASE_PATH}/apple-icon.png`, sizes: "180x180" }],
  },
  openGraph: {
    type: "website",
    url: SITE_URL + BASE_PATH,
    title: "LUCID — See the engineering behind the scroll",
    description: OG_DESCRIPTION,
    siteName: "LUCID",
    images: [
      {
        url: `${BASE_PATH}/og-image.png`,
        width: 1200,
        height: 630,
        alt: "LUCID — Wake up inside the scroll.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "LUCID — See the engineering behind the scroll",
    description: OG_DESCRIPTION,
    images: [`${BASE_PATH}/og-image.png`],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark antialiased`}
    >
      <body className="min-h-screen bg-black text-white">{children}</body>
    </html>
  );
}
