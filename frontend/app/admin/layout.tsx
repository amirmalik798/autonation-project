import "./admin-experience.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "AutoNation Rwanda Admin",
  description: "Private vehicle inventory administration.",
  robots: {
    index: false,
    follow: false,
    noarchive: true,
  },
};

export default function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
