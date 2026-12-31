"use client";
import { useApolloClient } from "@apollo/client/react";
import { usePathname, useSelectedLayoutSegments } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import DashBar from "../app/diary/DashBar";
import { DiaryFilters } from "../app/diary/DiaryFilters";
import { REFRESH_DIARY_EVENT } from "../app/diary/diaryUtils";
import { UserLayoutLinks } from "../app/user/UserLayoutLinks";
import { useClickOutside } from "../hooks";
import { BrokenSourcesBadge } from "./BrokenSourcesBadge";
import { CouldntSave } from "./CouldntSave";
import { GraphQLListener } from "./GraphQLListener";
import { OPEN_SEARCH_EVENT } from "./Search";
import UserStuffLink from "./UserStuffLink";

export default function UserStuff() {
  const currentHref = usePathname();
  const [isSettingsBarOpen, setIsSettingsBarOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setIsSettingsBarOpen(false), isSettingsBarOpen);

  useEffect(() => {
    if (currentHref !== "/user/settings") {
      // eslint-disable-next-line react-hooks/set-state-in-effect, @eslint-react/set-state-in-effect
      setIsSettingsBarOpen(false);
    }
  }, [currentHref]);

  useEffect(() => {
    // Or the first press in the search would be spent on closing the bar
    const close = () => setIsSettingsBarOpen(false);
    window.addEventListener(OPEN_SEARCH_EVENT, close);
    return () => window.removeEventListener(OPEN_SEARCH_EVENT, close);
  }, []);

  const client = useApolloClient();

  // The diary that's open, also under a popup, which has an address of its own
  const segments = useSelectedLayoutSegments();
  const isDiaryOfEverything = segments.length === 1 && segments[0] === "diary";
  const only =
    segments[0] === "diary" && segments[1] === "only" ? segments[2] : undefined;
  // Its filters get out of the way once it's scrolled a bit, not at a brush of
  // the trackpad, unless one is on, until they're asked for with its button
  const [areFiltersShown, setAreFiltersShown] = useState(true);
  useEffect(() => {
    if (!isDiaryOfEverything || !areFiltersShown) return;

    let scrolled = 0;
    let lastTouch: Touch | undefined;
    // The diary scrolls by itself too, to NOW and to stay put as days come in,
    // so what the page scrolls counts only while the mouse is held, as it is
    // on a scrollbar
    let isMouseHeld = false;
    let lastScroll = [window.scrollX, window.scrollY] as const;
    const hide = (e: Event) => {
      // Not by what's scrolled in the bar itself, or in a popup over the diary
      if (
        e.target instanceof Element &&
        (ref.current?.contains(e.target) || e.target.closest("dialog"))
      ) {
        return;
      }
      if (e instanceof WheelEvent) {
        scrolled += Math.abs(e.deltaX) + Math.abs(e.deltaY);
      } else if (e instanceof TouchEvent) {
        const touch = e.touches[0];
        if (touch && touch.identifier === lastTouch?.identifier) {
          scrolled +=
            Math.abs(touch.clientX - lastTouch.clientX) +
            Math.abs(touch.clientY - lastTouch.clientY);
        }
        lastTouch = touch;
      } else if (e instanceof KeyboardEvent) {
        // By as far as the keys that scroll take a page, when they aren't
        // for what they're pressed in
        if (
          !e.defaultPrevented &&
          !(
            e.target instanceof Element &&
            e.target.matches(
              "input, textarea, select, button, [contenteditable]",
            )
          )
        ) {
          if (e.key.startsWith("Arrow")) scrolled += 40;
          else if (/^( |Page(Up|Down)|Home|End)$/.test(e.key)) scrolled += 400;
        }
      } else if (e instanceof PointerEvent) {
        isMouseHeld = e.pointerType === "mouse" && e.buttons > 0;
      } else {
        if (isMouseHeld) {
          scrolled +=
            Math.abs(window.scrollX - lastScroll[0]) +
            Math.abs(window.scrollY - lastScroll[1]);
        }
        lastScroll = [window.scrollX, window.scrollY];
      }
      if (scrolled > 40) setAreFiltersShown(false);
    };
    const types = [
      "wheel",
      "touchmove",
      "keydown",
      "pointerdown",
      "pointermove",
      "pointerup",
      "scroll",
    ];
    for (const type of types) {
      window.addEventListener(type, hide, { passive: true });
    }
    return () => {
      for (const type of types) window.removeEventListener(type, hide);
    };
  }, [isDiaryOfEverything, areFiltersShown]);

  // The bar is near-opaque instead of blurring what's under it: a blur over
  // the diary is redrawn on every frame of a scroll.
  return (
    <div
      ref={ref}
      className="fixed left-1/2 z-50 flex max-w-[calc(100%-2.5rem)] -translate-x-1/2 transform items-center gap-x-2 rounded-2xl border border-[yellow]/25 bg-[#dea828]/90 py-0.5 pr-0 pl-2 sm:gap-2 lg:z-6 pointer-coarse:bottom-2 pointer-fine:top-4"
      style={{
        boxShadow:
          "0 0 48px rgba(0, 0, 0, 0.5), 0 0 24px #edab00, 0 0 24px #edab00, 0 0 6px rgba(0, 0, 0, 1), 0 0 1px rgba(0, 0, 0, 1)",
      }}
    >
      <Suspense>
        <GraphQLListener />
      </Suspense>
      <UserStuffLink
        href="/diary"
        onClick={(e) => {
          setAreFiltersShown(true);
          if (
            currentHref === "/diary" ||
            currentHref === "/" ||
            currentHref.startsWith("/diary/only/")
          ) {
            e.preventDefault();

            const nowDivider =
              document.querySelector<HTMLElement>(".now-divider");
            const el = nowDivider?.closest<HTMLElement>(
              ".diary-agenda-day-entry",
            )?.parentElement;
            if (!el) return;

            const viewportHeight = window.innerHeight;
            const viewportWidth = window.innerWidth;
            const elVerticalCenter = el.offsetTop + el.offsetHeight / 2;
            const elHorizontalCenter = el.offsetLeft + el.offsetWidth / 2;
            const scrollTop = window.scrollY;
            const scrollLeft = window.scrollX;
            nowDivider.scrollIntoView();
            // Today in the middle, or as near to it as keeps NOW within the middle
            // half of the screen when today is taller than that
            const nowRect = nowDivider.getBoundingClientRect();
            const nowCenter = window.scrollY + nowRect.top + nowRect.height / 2;
            window.scrollTo(
              elHorizontalCenter - viewportWidth / 2 + el.offsetWidth / 2,
              Math.min(
                Math.max(
                  elVerticalCenter - viewportHeight / 2,
                  nowCenter - viewportHeight * 0.75,
                ),
                nowCenter - viewportHeight * 0.25,
              ),
            );

            // If we are already roughly scrolled to the right place, refetch active queries
            if (
              Math.abs(scrollTop - window.scrollY) < 10 &&
              Math.abs(scrollLeft - window.scrollX) < 10
            ) {
              void client.refetchQueries({ include: "active" });
              // Second, so a query for the same days joins the refetch's request
              window.dispatchEvent(new Event(REFRESH_DIARY_EVENT));
            }
          }
        }}
      >
        📔
      </UserStuffLink>
      <UserStuffLink
        href="/user/settings"
        // The sources are in the bar it opens
        badge={isSettingsBarOpen ? null : <BrokenSourcesBadge />}

        onClick={(e) => {
          e.preventDefault();
          setIsSettingsBarOpen((s) => !s);
        }}
      >
        🌞
      </UserStuffLink>
      <div className="flex-1 overflow-auto">
        <Suspense fallback={<div className="min-h-12.5 min-w-xs" />}>
          <DashBar />
        </Suspense>
      </div>
      {!isSettingsBarOpen && (only || isDiaryOfEverything) ? (
        <DiaryFilters only={only} isTuckedAway={!only && !areFiltersShown} />
      ) : null}
      <div className="absolute left-1/2 z-100 w-[95%] -translate-x-1/2 transform pointer-coarse:bottom-full pointer-fine:top-full">
        {isSettingsBarOpen && <UserLayoutLinks className="m-0" />}
        <CouldntSave />
      </div>
    </div>
  );
}
