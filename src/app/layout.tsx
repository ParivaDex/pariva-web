import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import WalletProvider from "../components/WalletProvider";
import QueryProvider from "../components/QueryProvider";
import Navbar from "../components/Navbar";
import BalanceBar from "../components/BalanceBar";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ParivaDex - Anonymous Perpetuals Trading",
  description: "Trade perpetuals anonymously on Pacifica via stealth wallets",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased dark`}
    >
      <body className="min-h-full flex flex-col bg-gray-950 text-white">
        <QueryProvider>
          <WalletProvider>
            <Navbar />
            <BalanceBar />
            <main className="flex-1 justify-center items-center max-w-full px-4">{children}</main>
          </WalletProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
