import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'IssuePilot — AI Assistant for Open-Source Developers',
  description:
    'Explore unfamiliar GitHub repositories, inspect architecture, discover beginner-friendly issues, and track open-source contributions.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#090d16] font-sans text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}
