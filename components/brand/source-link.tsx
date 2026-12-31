import { BRAND } from "@/lib/brand";

/** The way to the code of this site, which its license (AGPL-3.0) asks for. */
export function SourceLink() {
  return (
    <a
      href={BRAND.source}
      target="_blank"
      rel="noopener noreferrer"
      className="whitespace-nowrap rounded-control font-bold hover:text-text"
    >
      Source code
    </a>
  );
}
