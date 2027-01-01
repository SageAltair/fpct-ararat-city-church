import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";
import "./fpct-design-overrides.css";
import "./public-design-system.css";
import PublicSiteChrome from "./components/PublicSiteChrome";
import { ThemeProvider } from "./ThemeProvider";

// Per-request CSP nonces cannot be attached to statically prerendered HTML.
export const dynamic = "force-dynamic";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const metadata: Metadata = {
 title:{default:"FPCT Ararat City Church | Wafikie. Wabadilishe. Wawezeshe.",template:"%s | FPCT Ararat City Church"},
 description:"FPCT Ararat City Church, Singida, Tanzania. Tunamfikisha mwanadamu kwa Kristo, tunamjenga katika Neno la Mungu na kumwezesha kuishi maisha yenye kusudi na tija.",
 icons:{icon:`${basePath}/assets/brand/fpct-logo.jpg`,shortcut:`${basePath}/assets/brand/fpct-logo.jpg`,apple:`${basePath}/assets/brand/fpct-logo.jpg`},
};
export default async function RootLayout({children}:Readonly<{children:React.ReactNode}>){
 const requestHeaders = await headers();
 const locale = requestHeaders.get("x-fpct-locale") === "en" ? "en" : "sw";
 return <html lang={locale} suppressHydrationWarning><body><ThemeProvider><PublicSiteChrome>{children}</PublicSiteChrome></ThemeProvider></body></html>;
}
