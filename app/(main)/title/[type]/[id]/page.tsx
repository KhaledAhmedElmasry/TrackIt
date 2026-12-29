import { Suspense } from "react";
import { TitlePage } from "@/components/title/title-page";
import { PageLoading } from "@/components/ui/page";

interface PageParams {
  params: Promise<{ type: string; id: string }>;
}

export default function Page({ params }: PageParams) {
  return (
    <Suspense fallback={<PageLoading />}>
      <TitlePage params={params} />
    </Suspense>
  );
}
