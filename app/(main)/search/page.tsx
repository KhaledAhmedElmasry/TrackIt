import type { Metadata } from "next";
import { SearchResults } from "@/components/search/search-results";

export const metadata: Metadata = { title: "Search" };

export default function SearchPage() {
  return (
    <div className="flex flex-col gap-6">
      {/* In a wide window it stands beside the search itself */}
      <h1 className="beside-search font-bold text-[42px] leading-[1.1] tracking-[-0.8px] max-lg:sr-only">Search</h1>
      <SearchResults />
    </div>
  );
}
