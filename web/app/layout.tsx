import "./globals.css";
import "./home.css";
import "./results.css";
import "./panels.css";
import "./playground.css";
import "./practice.css";
import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "QueryMesh | Search smarter. Scale further.",
  description:
    "Find developer documentation by describing a problem or naming an API.",
  icons: { icon: "/querymesh.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
