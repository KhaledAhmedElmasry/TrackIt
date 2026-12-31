import type { Metadata, Viewport } from "next";
import { Inter, Mona_Sans } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";
import { AuthProvider } from "@/components/auth/auth-context";
import { OfflineProvider } from "@/components/pwa/offline-context";
import { ServiceWorkerRegister } from "@/components/pwa/service-worker-register";
import { BRAND, BRAND_COLORS } from "@/lib/brand";

const inter = Inter({ variable: "--font-inter", subsets: ["latin", "latin-ext"] });
/** For titles. Its letters can be made wider, which `font-stretch` in look.css does. */
const mona = Mona_Sans({ variable: "--font-mona", subsets: ["latin", "latin-ext"], axes: ["wdth"] });

export const viewport: Viewport = {
  themeColor: BRAND_COLORS.background,
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "dark",
};

export const metadata: Metadata = {
  title: { default: BRAND.name, template: `%s | ${BRAND.name}` },
  description: BRAND.description,
  manifest: "/manifest.webmanifest",
  applicationName: BRAND.name,
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: BRAND.name },
  icons: {
    icon: [
      { url: "/icons/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} ${mona.variable}`}>
      <body className="font-sans">
        <AuthProvider>
          <OfflineProvider>
            <ServiceWorkerRegister />
            {children}
          </OfflineProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
