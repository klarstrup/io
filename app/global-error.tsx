"use client";
import { useEffect } from "react";

const RELOAD_DELAY_MS = 30 * 1000;

/**
 * Takes the place of the whole page when it crashes, and with that of anything
 * that reloads or refreshes it, so it reloads itself. Screens on the wall have
 * nobody to do it.
 */
export default function GlobalError({ error }: { error: unknown }) {
  useEffect(() => {
    // It's for reading the error there, and Fast Refresh recovers from it
    if (process.env.NODE_ENV === "development") return;

    const timeout = setTimeout(() => {
      // In case it crashes on something in the cache
      for (const key of Object.keys(window.localStorage)) {
        if (key.startsWith("apollo-cache-persist")) {
          window.localStorage.removeItem(key);
        }
      }
      window.location.reload();
    }, RELOAD_DELAY_MS);
    return () => clearTimeout(timeout);
  }, []);

  return (
    <html lang="en">
      <body
        style={{
          padding: "2em",
          background: "#edab00",
          font: "1.5em sans-serif",
        }}
      >
        <p>💥 This page crashed, it’ll reload in a moment.</p>
        <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
          {String(error)}
        </pre>
      </body>
    </html>
  );
}
