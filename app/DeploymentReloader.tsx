"use client";
import { useEffect, useState } from "react";
import { useVisibilityAwarePollInterval } from "../hooks";
import { useIdle } from "../hooks/useIdle";
import useInterval from "../hooks/useInterval";
import { isOtherDeployment } from "../utils";

const CHECK_INTERVAL_MS = 5 * 60 * 1000;

/**
 * Reloads the page once a new deployment is live and nobody is using the page,
 * so pages left open, like a screen on the wall, show new deploys.
 *
 * router.refresh() can't do this: it keeps the page's JavaScript, and its
 * requests carry the page's deployment ID, which Vercel's Skew Protection uses
 * to route them back to that deployment. /api/version is fetched without it.
 *
 * The service worker opens /diary from the copy saved on the last visit and
 * saves a fresh one in the background, so after a deploy the first reload shows
 * the old page once more, and its own reload shows the new deploy.
 */
export function DeploymentReloader() {
  const [isOutdated, setIsOutdated] = useState(false);
  // Long enough to not lose a workout being logged to a rest between sets
  const isIdle = useIdle(30 * 60 * 1000);

  const check = async () => {
    // Next.js replaces this with the deployment the page was loaded from
    const pageDeploymentId = process.env.NEXT_DEPLOYMENT_ID || undefined;
    if (!pageDeploymentId || isOutdated) return;

    try {
      const response = await fetch("/api/version", { cache: "no-store" });
      if (!response.ok) return;
      const { deploymentId } = (await response.json()) as {
        deploymentId: string | null;
      };
      if (isOtherDeployment(pageDeploymentId, deploymentId)) {
        setIsOutdated(true);
      }
    } catch {
      // Offline or an error page: the next check tries again
    }
  };

  // Polls only while the page is visible, and checks when it becomes visible
  useInterval(check, useVisibilityAwarePollInterval(CHECK_INTERVAL_MS), true);

  useEffect(() => {
    const handleOnline = () => void check();
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  });

  useEffect(() => {
    if (isOutdated && isIdle) window.location.reload();
  }, [isOutdated, isIdle]);

  return null;
}
