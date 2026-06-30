import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Vantage — Photo Geolocation Investigator',
  description: 'AI-powered photo geolocation using multi-stage evidence pipeline',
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
