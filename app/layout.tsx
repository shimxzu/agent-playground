import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Agent Playground",
  description: "Claude-powered agent yang bisa pake tools beneran",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="font-sans">{children}</body>
    </html>
  );
}
