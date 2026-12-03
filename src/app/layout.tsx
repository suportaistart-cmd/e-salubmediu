import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SalubMediu",
  description: "Declarația de impunere, evidența deșeurilor și dosarul de control, într-un singur loc.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = { themeColor: "#166534" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ro">
      <body className="antialiased min-h-screen">{children}</body>
    </html>
  );
}
