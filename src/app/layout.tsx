import type { Metadata } from "next";
import "./globals.css";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const metadata: Metadata = {
  title: {
    default: "FPCT Ararat City Church | Reach. Transform. Empower.",
    template: "%s | FPCT Ararat City Church",
  },
  description:
    "FPCT Ararat City Church in Singida, Tanzania leads people to Christ, builds them through God's Word, and empowers them to live purposeful and productive lives.",
  icons: {
    icon: `${basePath}/assets/brand/fpct-logo.jpg`,
    shortcut: `${basePath}/assets/brand/fpct-logo.jpg`,
    apple: `${basePath}/assets/brand/fpct-logo.jpg`,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
