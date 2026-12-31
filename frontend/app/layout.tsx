import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./public-experience.css";
import "./resilience.css";
import { NetworkStatus } from "./components/network-status";

export const metadata: Metadata = {
  title: "AutoNation Rwanda | Your Journey, Our Drive",
  description:
    "Explore vehicles, automotive care, genuine parts and flexible vehicle-financing enquiries with AutoNation Rwanda.",
  applicationName: "AutoNation Rwanda",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#080d17",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body><a className="skip-link" href="#main-content">Skip to main content</a><NetworkStatus />{children}</body>
    </html>
  );
}
