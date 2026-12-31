import Image from "next/image";
import { SourceLink } from "@/components/brand/source-link";
import { BRAND } from "@/lib/brand";
import { Part, Row } from "./part";

export function About() {
  return (
    <Part title="About">
      <Row
        title={BRAND.name}
        text={
          <>
            Free software under the <span className="whitespace-nowrap">AGPL-3.0</span> license.
          </>
        }
        action={
          <span className="quiet text-sm">
            <SourceLink />
          </span>
        }
      />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <Image src="/tmdb-logo.png" alt="TMDB" width={90} height={12} />
        <p className="min-w-0 flex-1 basis-[240px] quiet text-sm text-pretty">
          Titles, texts and pictures come from TMDB. {BRAND.name} uses the TMDB API but is not endorsed or certified by
          TMDB.
        </p>
      </div>
    </Part>
  );
}
