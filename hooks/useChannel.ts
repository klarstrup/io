"use client";
import type { InboundMessage, Realtime } from "ably";
import { useEffect, useEffectEvent } from "react";

// ably is big and realtime updates aren't needed to show the page, so it's only
// loaded, and the one shared connection opened, once something subscribes after
// the page has loaded
let realtimeClient: Promise<Realtime> | undefined;
const getRealtimeClient = () =>
  (realtimeClient ??= import("ably").then(
    ({ Realtime }) =>
      new Realtime({
        key: "qb4STQ.ARokgg:e0n62NscHz8TTXG9PaGb26OWks0IBp-LSKIxh7LmxFw",
      }),
  ));

/** Calls onMessage with each message on the channel. Pass no channel name to not subscribe. */
export function useChannel(
  channelName: string | undefined,
  onMessage: (message: InboundMessage) => void,
) {
  const handleMessage = useEffectEvent(onMessage);

  useEffect(() => {
    if (!channelName) return;

    let unsubscribe: (() => void) | undefined;
    let isCancelled = false;
    const listener = (message: InboundMessage) => handleMessage(message);

    const subscribe = () => {
      void getRealtimeClient().then((client) => {
        if (isCancelled) return;
        const channel = client.channels.get(channelName);
        channel.subscribe(listener).catch((error: unknown) => {
          console.error(error);
        });
        unsubscribe = () => channel.unsubscribe(listener);
      });
    };
    // Wait until the page has loaded, so ably doesn't compete with it
    if (document.readyState === "complete") subscribe();
    else window.addEventListener("load", subscribe, { once: true });

    return () => {
      isCancelled = true;
      window.removeEventListener("load", subscribe);
      unsubscribe?.();
    };
  }, [channelName]);
}
