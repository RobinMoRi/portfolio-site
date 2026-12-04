import { PrismicPreview } from "@prismicio/next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { Metadata, Viewport } from "next";

import { getSiteContent } from "@/lib/content";
import { SITE_URL } from "@/lib/site";
import { repositoryName } from "@/prismicio";

import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const { home } = await getSiteContent();

  return {
    title: home.meta.title,
    description: home.meta.description,
    metadataBase: new URL(SITE_URL),
    openGraph: {
      title: home.meta.title,
      description: home.meta.description,
      url: SITE_URL,
      type: "website",
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#090909",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-dvh bg-bg font-sans text-fg">
        {children}
        <PrismicPreview repositoryName={repositoryName} />
      </body>
    </html>
  );
}
