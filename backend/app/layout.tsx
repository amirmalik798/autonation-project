import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "AutoNation Rwanda API",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", background: "#080d17", color: "#f4f6f9", fontFamily: "Arial, sans-serif" }}>
        {children}
      </body>
    </html>
  );
}
