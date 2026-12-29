import type { Metadata } from "next";
import { Lists } from "@/components/lists/lists";

export const metadata: Metadata = { title: "My lists" };

export default function ListsPage() {
  return <Lists />;
}
