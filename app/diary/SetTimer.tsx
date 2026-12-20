"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/FormButtons";

/** Long enough to put the phone down and get in place */
const COUNTDOWN_SECONDS = 10;

const formatSeconds = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/**
 * Times a set: counts down to its start, then up until it's stopped, past its
 * target if it has one. It beeps for the last of the countdown, the start and
 * the target, as the screen is rarely in sight then.
 */
export function SetTimer({
  target,
  onStop,
  onCancel,
}: {
  /** In seconds */
  target?: number;
  onStop: (seconds: number) => void;
  onCancel: () => void;
}) {
  const [startAt] = useState(() => Date.now() + COUNTDOWN_SECONDS * 1000);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(interval);
  }, []);

  // The beeps are set up front, on the sound's own clock, which keeps time
  // when the page's timers are held back
  useEffect(() => {
    const audio = new AudioContext();
    const beep = (at: number, frequency: number, duration: number) => {
      // Already sounded, when the workout was closed and opened again
      if (at < 0) return;

      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.frequency.value = frequency;
      gain.gain.value = 0.3;
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start(audio.currentTime + at);
      oscillator.stop(audio.currentTime + at + duration);
    };
    const untilStart = (startAt - Date.now()) / 1000;
    for (const secondsBefore of [3, 2, 1]) {
      beep(untilStart - secondsBefore, 660, 0.12);
    }
    beep(untilStart, 990, 0.5);
    if (target) {
      beep(untilStart + target, 990, 0.15);
      beep(untilStart + target + 0.25, 990, 0.15);
      beep(untilStart + target + 0.5, 1320, 0.5);
    }

    return () => void audio.close();
  }, [startAt, target]);

  // The screen would go dark in the middle of a long one
  useEffect(() => {
    let isOver = false;
    let wakeLock: WakeLockSentinel | undefined;
    navigator.wakeLock?.request("screen").then(
      (sentinel) => {
        if (isOver) void sentinel.release();
        else wakeLock = sentinel;
      },
      () => {},
    );
    return () => {
      isOver = true;
      void wakeLock?.release();
    };
  }, []);

  const elapsed = (now - startAt) / 1000;
  const seconds = Math.floor(elapsed);
  const hasReachedTarget = Boolean(target && seconds >= target);

  // For a phone in a pocket or on the floor
  const hasStarted = elapsed >= 0;
  const buzzedRef = useRef({ start: false, target: false });
  useEffect(() => {
    if (hasStarted && !buzzedRef.current.start) {
      buzzedRef.current.start = true;
      navigator.vibrate?.(300);
    }
    if (hasReachedTarget && !buzzedRef.current.target) {
      buzzedRef.current.target = true;
      navigator.vibrate?.([150, 100, 150, 100, 400]);
    }
  }, [hasStarted, hasReachedTarget]);

  return (
    <div
      className={
        "flex flex-col items-center gap-2 rounded-xl p-3 " +
        (!hasStarted
          ? "bg-[#ff0]"
          : hasReachedTarget
            ? "bg-green-200"
            : "bg-white")
      }
    >
      <div className="text-sm font-semibold">
        {!hasStarted
          ? "Get ready"
          : hasReachedTarget
            ? "Goal reached"
            : target
              ? `Goal ${formatSeconds(target)}`
              : "Go"}
      </div>
      <div
        role="timer"
        className="text-7xl leading-none font-semibold tabular-nums"
      >
        {hasStarted ? formatSeconds(seconds) : Math.ceil(-elapsed)}
      </div>
      {target ? (
        <div className="h-2 w-full overflow-hidden rounded-full bg-black/10">
          <div
            className={
              "h-full " + (hasReachedTarget ? "bg-green-500" : "bg-black")
            }
            style={{
              width: `${Math.min(Math.max(elapsed / target, 0), 1) * 100}%`,
            }}
          />
        </div>
      ) : null}
      <div className="flex w-full items-center gap-2">
        {hasStarted ? (
          <Button
            className="flex-1 py-3 text-xl"
            onClick={() => onStop(seconds)}
          >
            Stop
          </Button>
        ) : null}
        <button
          type="button"
          onClick={onCancel}
          className={"cursor-pointer px-1" + (hasStarted ? "" : " mx-auto")}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
