import type { Metadata } from "next";
import { SearchResults } from "@/components/search/search-results";

export const metadata: Metadata = { title: "Search" };

export default function SearchPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="title-page max-md:sr-only md:pt-1">Search</h1>
      <SearchResults />
    </div>
  );
}
