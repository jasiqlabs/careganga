import type { Metadata } from "next";
import { Caveat, Merriweather, Poppins } from "next/font/google";
import "./globals.css";
import "./cg-site.css";
import "./cg-operations-reference.css";
import { PublicAppClientWrapper } from "./public-app-client-wrapper";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  display: "swap",
  variable: "--font-poppins"
});

const merriweather = Merriweather({
  subsets: ["latin"],
  weight: ["400", "700", "900"],
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-merriweather"
});

const caveat = Caveat({
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
  variable: "--font-caveat"
});

export const metadata: Metadata = {
  title: "CareGanga Foundation",
  description: "CareGanga Foundation operations and healthcare assistance"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${poppins.variable} ${merriweather.variable} ${caveat.variable}`}>
      <body className={poppins.className} suppressHydrationWarning>
        <PublicAppClientWrapper>
          {children}
        </PublicAppClientWrapper>
      </body>
    </html>
  );
}
