import type { Metadata } from "next";
import { AppConnected } from "@/components/auth/app-connected";

export const metadata: Metadata = { title: "Forgaya", robots: { index: false } };

export default function ConnectedPage() {
  return <AppConnected />;
}
