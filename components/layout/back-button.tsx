"use client";

import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";

/** The way back on a phone, where an installed site has no button of the browser. */
export function BackButton() {
  const router = useRouter();
  const goBack = () => {
    // Opened from a link outside the site, so there is nothing to go back to
    if (window.history.length > 1) router.back();
    else router.push("/");
  };
  return (
    <button
      type="button"
      aria-label="Back"
      onClick={goBack}
      className="flex size-11 items-center justify-center glass rounded-full transition-[scale] duration-[140ms] active:scale-96"
    >
      <Icon name="back" size={20} />
    </button>
  );
}
