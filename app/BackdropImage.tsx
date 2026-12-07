"use client";
import Image from "next/image";
import { useSyncExternalStore } from "react";
import backdrop from "../public/bg-desktop.webp";

const subscribe = (onChange: () => void) => {
  window.addEventListener("load", onChange);
  return () => window.removeEventListener("load", onChange);
};
const getIsPageLoaded = () => document.readyState === "complete";
const getServerIsPageLoaded = () => false;

/**
 * The backdrop only loads once the page has, so it doesn't compete with the
 * page's scripts on a slow connection. Until then the blurred placeholder the
 * layout renders underneath shows.
 */
export function BackdropImage() {
  const isPageLoaded = useSyncExternalStore(
    subscribe,
    getIsPageLoaded,
    getServerIsPageLoaded,
  );

  if (!isPageLoaded) return null;

  return (
    <Image
      src={backdrop}
      alt=""
      unoptimized
      fill
      decoding="sync"
      className="pointer-events-none fixed! inset-0 -z-10 object-cover select-none"
    />
  );
}
