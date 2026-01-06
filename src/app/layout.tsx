import './globals.css';
import type { ReactNode } from 'react';

export const metadata = {
  title: 'Food Check',
  description: 'Barcode-first nutrition lookup using Open Food Facts',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <main>{children}</main>
      </body>
    </html>
  );
}
