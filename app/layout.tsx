import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "D2C Support & Returns Agent (demo)",
  description: "Policy-grounded, order-aware, human-reviewed support drafts. Unofficial demo with mock orders.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <span className="brand">
            Support Agent<small>policy-grounded · human-reviewed</small>
          </span>
          <nav className="nav">
            <Link href="/">Console</Link>
            <Link href="/policy">Policy snapshot</Link>
            <Link href="/orders">Mock orders</Link>
            <Link href="/evals">Evals</Link>
          </nav>
          <span className="disclaimer">Unofficial demo · not affiliated with Plum · mock order data · nothing is ever sent</span>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
