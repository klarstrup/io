"use client";
import { getImageProps } from "next/image";
import { useSyncExternalStore } from "react";
import backdrop from "../public/bg-desktop.webp";
import portraitBackdrop from "../public/bg-portrait.webp";

const subscribe = (onChange: () => void) => {
  window.addEventListener("load", onChange);
  return () => window.removeEventListener("load", onChange);
};
const getIsPageLoaded = () => document.readyState === "complete";
const getServerIsPageLoaded = () => false;

const imageOptions = {
  alt: "",
  unoptimized: true,
  fill: true,
  decoding: "sync",
} as const;
const { props: imageProps } = getImageProps({ ...imageOptions, src: backdrop });
const {
  props: { src: portraitSrc },
} = getImageProps({ ...imageOptions, src: portraitBackdrop });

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
    <picture>
      {/* Covering a portrait screen only shows the middle of the backdrop, so
          those get a crop of the middle, which takes under half the memory to
          decode. Phones stay under 3:4 whether their toolbars show or not, so
          they don't switch between the two. */}
      <source media="(max-aspect-ratio: 3/4)" srcSet={portraitSrc} />
      <img
        {...imageProps}
        alt=""
        className="pointer-events-none fixed! inset-0 -z-10 object-cover select-none"
      />
    </picture>
  );
}
