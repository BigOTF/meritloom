import type { Metadata } from "next";
import "@fontsource-variable/manrope";
import "./globals.css";
import "./theme.css";

export const metadata: Metadata = {
  title: "Meritloom",
  description: "Build a resume grounded in your experience.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
