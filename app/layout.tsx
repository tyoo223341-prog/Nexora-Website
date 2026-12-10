import type { Metadata } from "next";
import "./globals.css";
import StartupGate from "@/components/StartupGate";
export const metadata: Metadata = { title: "NEXORA — All in one", description: "Satu ruang untuk semua aktivitas digitalmu." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="id"><body><StartupGate>{children}</StartupGate></body></html>;
}
