"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Dialog } from "@/components/ui/dialog";
import { BRAND } from "@/lib/brand";
import { useAuth } from "./auth-context";
import { TmdbKeyForm } from "./tmdb-key-form";

/** Asks a new viewer for their own TMDB key, because nothing can be found without it. */
export function FirstRunDialog() {
  const { user } = useAuth();
  const [isSkipped, setIsSkipped] = useState(false);
  if (!user || user.hasTmdbKey || isSkipped) return null;
  return <KeyQuestion onSkip={() => setIsSkipped(true)} />;
}

function KeyQuestion({ onSkip }: { onSkip: () => void }) {
  // Settings asks for the key in the page itself
  if (usePathname() === "/profile") return null;
  return (
    <Dialog title="Add your free TMDB key" onClose={onSkip}>
      <p className="mt-3 mb-1">
        {BRAND.name} gets its titles and posters from TMDB with your own key. The key is free, and it is saved encrypted.
      </p>
      <TmdbKeyForm cancel={{ label: "Not now", onPress: onSkip }} />
    </Dialog>
  );
}
