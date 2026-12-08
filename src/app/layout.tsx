import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MyOffice | SmartERP",
  description: "A connected workspace for people, attendance, and leave.",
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
