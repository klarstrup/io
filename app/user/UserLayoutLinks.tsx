"use client";
import { useState } from "react";
import { twMerge } from "tailwind-merge";
import { BrokenSourcesBadge } from "../../components/BrokenSourcesBadge";
import { OPEN_SEARCH_EVENT } from "../../components/Search";
import UserStuffLink from "../../components/UserStuffLink";
import { useSession } from "../../lib/auth-client";

export function UserLayoutLinks({ className }: { className?: string }) {
  const image = useSession().data?.user.image;
  const [failedImage, setFailedImage] = useState<string | null>(null);

  // The icons shrink to fit on a phone, where Android's emoji are the widest
  return (
    <div
      className={twMerge(
        `mx-2 mb-4 flex items-center justify-evenly gap-x-1 overflow-hidden border border-black/25 bg-[#edab00] px-1 py-2 *:text-[min(2.25rem,7.1vw)] pointer-coarse:rounded-t-2xl pointer-coarse:border-b-0 pointer-fine:rounded-b-2xl pointer-fine:border-t-0`,
        className,
      )}
    >
      <UserStuffLink href="/user/settings" title="Settings">
        {image && image !== failedImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image}
            alt="Settings"
            referrerPolicy="no-referrer"
            onError={() => setFailedImage(image)}
            className="inline-block size-[1em] max-w-none rounded-full object-cover align-middle"
          />
        ) : (
          "👤"
        )}
      </UserStuffLink>
      <UserStuffLink href="/user/goals">⚙️</UserStuffLink>
      <UserStuffLink href="/user/sources" badge={<BrokenSourcesBadge />}>
        📡
      </UserStuffLink>
      <UserStuffLink href="/user/locations">📍</UserStuffLink>
      <div className="h-7 w-[0.5px] rounded-full bg-[yellow]/50" />
      <UserStuffLink href="/lists">✅</UserStuffLink>
      <UserStuffLink href="/calendar">🗓️</UserStuffLink>
      <UserStuffLink
        href={"/events" as __next_route_internal_types__.RouteImpl<"/events">}
      >
        🏅
      </UserStuffLink>
      <button
        type="button"
        title="Search (/)"
        onClick={() => window.dispatchEvent(new Event(OPEN_SEARCH_EVENT))}
        className="cursor-pointer text-4xl"
      >
        🔎
      </button>
    </div>
  );
}
