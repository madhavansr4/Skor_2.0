import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SKOR — Score. Rise. Repeat.",
  description: "Your sports community. Play, connect and rise together.",
  applicationName: "SKOR",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "SKOR" }
};

export const viewport: Viewport = {
  themeColor: "#080b17",
  width: "device-width",
  initialScale: 1
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}