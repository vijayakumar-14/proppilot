import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin'],
});

const jetbrainsMono = JetBrains_Mono({
  variable: '--font-jetbrains-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'PropPilot — Institutional Prop Firm Risk & Trading Command Center',
  description:
    'Precision position sizing, real-time static & trailing drawdown tracking, trading journal analytics, payout modeling, and AI risk co-pilot for forex & prop firm traders.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body
        className={`${inter.variable} ${jetbrainsMono.variable} min-h-screen bg-[#09090B] text-[#FAFAFA] antialiased selection:bg-[#10B981]/30 selection:text-[#FAFAFA]`}
      >
        {children}
      </body>
    </html>
  );
}
