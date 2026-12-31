import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  icons: {
    icon: "/icon.svg",
    shortcut: "/favicon.svg",
    apple: "/icon.svg",
  },
  title: "CashFlow — Personal Finance Manager",
  description:
    "Track income, expenses and savings in PKR. Record transactions by chatting in English, Urdu or Roman Urdu, generate monthly and annual reports, and export to Excel.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
