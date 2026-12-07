"use client";
import { useEffect } from "react";

/** Registers the service worker in public/serwist/sw.js once the page has loaded. */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (
      process.env.NODE_ENV !== "production" ||
      !("serviceWorker" in navigator)
    ) {
      return;
    }

    const register = () => {
      navigator.serviceWorker
        .register("/serwist/sw.js", { scope: "/", updateViaCache: "none" })
        .catch((error: unknown) => {
          console.error(error);
        });
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });

    return () => window.removeEventListener("load", register);
  }, []);

  return null;
}
