import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GrAdIno",
  description: "Übungsprototyp: die nächste Aufgabe passt sich an den Lernstand an.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body>{children}</body>
    </html>
  );
}
