import Image from "next/image";
import { Logo } from "@/components/brand/logo";
import { SourceLink } from "@/components/brand/source-link";
import { BRAND } from "@/lib/brand";
import { Card } from "./card";

export function About() {
  return (
    <Card title="About">
      <div className="py-5">
        <Logo />
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 py-5">
        <Image src="/tmdb-logo.png" alt="TMDB" width={90} height={12} />
        <p className="min-w-0 flex-1 basis-[240px] quiet text-sm">
          Titles, texts and pictures come from TMDB. {BRAND.name} uses the TMDB API but is not endorsed or certified by TMDB.
        </p>
      </div>
      <p className="py-5 quiet text-sm">
        {BRAND.name} is free software under the AGPL-3.0 license. <SourceLink />
      </p>
    </Card>
  );
}
