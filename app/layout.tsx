import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SQL Pattern Lab",
  description: "A guided SQL interview practice workspace for data engineering patterns, planning, validation, and revision.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="antialiased">{children}</body>
    </html>
  );
}
