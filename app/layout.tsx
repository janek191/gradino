import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GrAdIno",
  description: "The next homework adapts to what the learner can do.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
