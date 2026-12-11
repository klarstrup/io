"use client";
import type { Route } from "next";
import { ButtonHTMLAttributes, DetailedHTMLProps } from "react";
import { useDismiss } from "../hooks/useDismiss";

export function BackButton<R extends string>({
  dismissTo,
  ...props
}: React.PropsWithChildren<
  DetailedHTMLProps<ButtonHTMLAttributes<HTMLButtonElement>, HTMLButtonElement>
> & { dismissTo?: Route<R> }) {
  const dismiss = useDismiss(dismissTo ?? "/diary");

  return <button {...props} onClick={dismiss} />;
}
