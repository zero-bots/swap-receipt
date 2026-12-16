import { Inter, Space_Grotesk, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--f-body" });
const grotesk = Space_Grotesk({ subsets: ["latin"], variable: "--f-head" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--f-mono" });

const TITLE = "Swap Receipt by ZeroBots: what your Solana swaps really cost";
const DESC = "Paste a Solana wallet. Get a receipt for every recent swap: the price you got against the market price that minute, fees, Jito tips and whether a bot sandwiched you. Every number links to its source.";
const OG = { url: "/og.png", width: 1280, height: 640, alt: "Swap Receipt: what did your Solana swaps really cost?" };
export const metadata = {
  metadataBase: new URL("https://receipt.zerobots.network"),
  title: TITLE, description: DESC,
  icons: { icon: "/logo.svg", apple: "/logo-512.png" },
  openGraph: { type: "website", url: "/", siteName: "Swap Receipt", title: TITLE, description: DESC, images: [OG] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESC, images: [OG.url] },
};
export const viewport = { width: "device-width", initialScale: 1, themeColor: "#0A0C0F" };

// Theme is set before paint so the page does not flash.
const THEME = `document.documentElement.classList.add("js");try{var t=localStorage.getItem("sr.theme");if(t)document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${inter.variable} ${grotesk.variable} ${mono.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME }} /></head>
      <body>{children}</body>
    </html>
  );
}
