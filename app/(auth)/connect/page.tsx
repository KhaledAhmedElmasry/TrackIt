import type { Metadata } from "next";
import { ConnectApp } from "@/components/auth/connect-app";

export const metadata: Metadata = { title: "Sign in to Forgaya", robots: { index: false } };

export default function ConnectPage() {
  return <ConnectApp />;
}
