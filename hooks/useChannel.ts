"use client";
import type { ChannelStateChange, InboundMessage, Realtime } from "ably";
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

/**
 * Calls onMessage with each message on the channel. Pass no channel name to not subscribe.
 *
 * After a disconnection of more than about two minutes, such as a phone that's
 * been locked, the channel reattaches without the messages sent meanwhile, and
 * onMissedMessages is called instead.
 */
export function useChannel(
  channelName: string | undefined,
  onMessage: (message: InboundMessage) => void,
  onMissedMessages?: () => void,
) {
  const handleMessage = useEffectEvent(onMessage);
  const handleMissedMessages = useEffectEvent(() => onMissedMessages?.());

  useEffect(() => {
    if (!channelName) return;

    let unsubscribe: (() => void) | undefined;
    let isCancelled = false;
    const listener = (message: InboundMessage) => handleMessage(message);
    const stateListener = (stateChange: ChannelStateChange) => {
      if (!stateChange.resumed) handleMissedMessages();
    };

    const subscribe = () => {
      void getRealtimeClient().then((client) => {
        if (isCancelled) return;
        const channel = client.channels.get(channelName);
        channel
          .subscribe(listener)
          // Listened to once attached, as the first attaching isn't resumed either
          .then(() => {
            if (!isCancelled) channel.on(["attached", "update"], stateListener);
          })
          .catch((error: unknown) => {
            console.error(error);
          });
        unsubscribe = () => {
          channel.unsubscribe(listener);
          channel.off(stateListener);
        };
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
