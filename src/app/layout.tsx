import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';

const geist = Geist({
  subsets: ['latin'],
  variable: '--font-geist',
  display: 'swap',
});

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Wrong-Universe Simulator — Physics & Intuition Lab',
  description:
    'Compare actual physical reality side by side with a universe where common misconceptions are true. Fixed-timestep dual-universe simulation instrument.',
  applicationName: 'Wrong-Universe Simulator',
};

export const viewport: Viewport = {
  themeColor: '#08090C',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geist.variable} ${geistMono.variable} dark`}
    >
      <body className="bg-[#08090C] text-[#F1F5F9] font-sans antialiased overflow-hidden selection:bg-[#22D3EE]/20 selection:text-[#F1F5F9]">
        {children}
      </body>
    </html>
  );
}
