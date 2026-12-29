import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { ApolloWrapper } from "../ApolloWrapper";
import { KeyboardShortcuts } from "../components/KeyboardShortcuts";
import { Search } from "../components/Search";
import UserStuff from "../components/UserStuff";
import Backdrop from "./Backdrop";
import { BackdropImage } from "./BackdropImage";
import { DeploymentReloader } from "./DeploymentReloader";
import { backdropPlaceholder } from "./backdropPlaceholder";
import LoadingIndicator from "./LoadingIndicator";
import { ServiceWorkerRegistration } from "./ServiceWorkerRegistration";
import "./page.css";

export const metadata = {
  title:
    process.env.NODE_ENV === "production"
      ? "io input/output"
      : "👩🏻‍🔬 io input/output",
  description: "what i've done",
} satisfies Metadata;

export const viewport: Viewport = {
  interactiveWidget: "resizes-content",
  minimumScale: 1,
};

export const DYNAMIC_BACKDROP = false;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className="relative flex flex-col">
        <ApolloWrapper>
          <LoadingIndicator />
          <Suspense>
            <UserStuff />
            <KeyboardShortcuts />
            <Search />
            {children}
          </Suspense>
          {DYNAMIC_BACKDROP ? (
            <Backdrop />
          ) : (
            <>
              <div
                aria-hidden
                className="pointer-events-none fixed inset-0 -z-10 bg-cover bg-center select-none"
                style={{ backgroundImage: `url(${backdropPlaceholder})` }}
              />
              <BackdropImage />
            </>
          )}
          <Analytics />
          <ServiceWorkerRegistration />
          <DeploymentReloader />
        </ApolloWrapper>
        <div id="modal-root" />
      </body>
    </html>
  );
}
