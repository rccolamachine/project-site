// app/layout.js
import { Geist, Geist_Mono, Press_Start_2P } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import "leaflet/dist/leaflet.css";
import SiteHeader from "@/components/SiteHeader";
import Footer from "@/components/Footer";
import TellMeHowTracker from "@/components/TellMeHowTracker";

const pixel = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-pixel",
});

const geistSans = Geist({ subsets: ["latin"], variable: "--font-sans" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono" });

export const metadata = {
  title:
    "rccolamachine | pixel sandboxes and vaporwave vibes. and a little ham.",
  description: "Lead SDET. Automation Architect. Vaporwave builder.",
  icons: {
    icon: [{ url: "/brand/pixel-rob.png", type: "image/png" }],
    shortcut: [{ url: "/brand/pixel-rob.png", type: "image/png" }],
    apple: [{ url: "/brand/pixel-rob.png", type: "image/png" }],
  },
  openGraph: {
    title: "Rob Chapleski",
    description: "Pixel sandboxes and vaporwave vibes. And a little ham.",
    url: "https://rccolamachine.com",
    siteName: "rccolamachine",
  },
};

export default function RootLayout({ children }) {
  const analyticsEnabled = process.env.NEXT_PUBLIC_ENABLE_ANALYTICS === "true";

  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${pixel.variable}`}
      >
        <div className="crtOverlay" aria-hidden="true" />
        <TellMeHowTracker />
        <div className="shell">
          <SiteHeader />
          <main className="main">{children}</main>
          <Footer />
        </div>
        {analyticsEnabled ? <Analytics /> : null}
      </body>
    </html>
  );
}
