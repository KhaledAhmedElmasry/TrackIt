"use client";

/**
 * Service Worker Registration Component
 * Registers public/sw.js on the client for PWA caching and offline capabilities.
 */

import { useEffect } from "react";

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      process.env.NODE_ENV === "production"
    ) {
      navigator.serviceWorker
        .register("/sw.js")
        .catch((error) => {
          console.warn("The service worker could not be registered:", error);
        });
    }
  }, []);

  return null;
}

