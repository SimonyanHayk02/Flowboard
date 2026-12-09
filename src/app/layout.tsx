import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "Flowboard",
  description: "Team task tracker",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

// System font stack (no build-time font download, so `npm run quickstart` works offline after install).
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
