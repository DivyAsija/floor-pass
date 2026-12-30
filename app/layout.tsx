import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Floor Pass — Parties & Artists in Indore",
  description:
    "Find your next night in Indore. Explore parties, meet the artists and join a Floor Pass guest list solo or with friends.",
  icons: { icon: "/favicon.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <head>
        <meta name="theme-color" content="#090909" />
        <link
          rel="preload"
          href="/fonts/anton.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
