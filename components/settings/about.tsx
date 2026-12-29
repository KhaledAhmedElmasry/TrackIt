import Image from "next/image";
import { Logo } from "@/components/brand/logo";
import { SourceLink } from "@/components/brand/source-link";
import { BRAND } from "@/lib/brand";
import { Card } from "./card";

export function About() {
  return (
    <Card title="About">
      <Logo />
      <div className="flex w-full flex-wrap items-center gap-5 border-line border-t pt-5">
        <Image src="/tmdb-logo.png" alt="TMDB" width={90} height={12} />
        <p className="text-info text-sm">
          Titles, texts and pictures come from TMDB. {BRAND.name} uses the TMDB API but is not endorsed or certified by TMDB.
        </p>
      </div>
      <p className="text-info text-sm">
        {BRAND.name} is free software under the AGPL-3.0 license. <SourceLink />
      </p>
    </Card>
  );
}
