import "./globals.css";
import type { Metadata } from "next";
export const metadata: Metadata = { title: "Uji Lokasi Apotek Pratama", description: "Alat internal evaluasi lokasi outlet baru dan kemitraan franchise" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="id"><body>{children}</body></html>);
}
