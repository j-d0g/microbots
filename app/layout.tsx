import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "microbots",
  description: "mission control for your agents",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
