import Image from "next/image";
import { Logo } from "@/components/brand/logo";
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
    </Card>
  );
}
