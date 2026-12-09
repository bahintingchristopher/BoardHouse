import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "StayLedger | Boarding House Manager",
  description:
    "Manage room availability, tenant rent, utility readings, and payments.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
