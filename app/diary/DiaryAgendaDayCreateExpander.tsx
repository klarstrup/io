"use client";
import { useRef, useState } from "react";
import { useClickOutside } from "../../hooks";

export function DiaryAgendaDayCreateExpander({
  children,
  inactiveButtonClassName,
}: {
  children: React.ReactNode;
  inactiveButtonClassName?: string;
}) {
  const [isActive, setIsActive] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setIsActive(false), isActive);

  return (
    <div
      ref={ref}
      className={
        "relative flex items-center gap-1 whitespace-nowrap " +
        (isActive ? "rounded-b-none" : "cursor-pointer")
      }
    >
      <button
        className={
          "flex h-5 w-5 cursor-pointer items-center justify-center rounded-lg leading-0 font-semibold shadow-sm " +
          (isActive ? "bg-gray-200" : inactiveButtonClassName || "bg-[#ff0]")
        }
        onClick={() => setIsActive(!isActive)}
      >
        <div
          className={
            "origin-center rotate-0 transform text-xs transition-all " +
            (isActive ? "rotate-45 transform" : "")
          }
        >
          ➕
        </div>
      </button>
      {/* Over what's next to it, and not pushing it aside */}
      {isActive && (
        <div className="absolute top-1/2 left-full z-10 ml-1 flex -translate-y-1/2 items-center gap-1">
          {children}
        </div>
      )}
    </div>
  );
}
