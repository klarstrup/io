import { Suspense } from "react";
import { UserLayoutLinks } from "./UserLayoutLinks";

export default function UserLayout({ children }: LayoutProps<"/user">) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col items-center p-2">
      <div className="relative flex w-full max-w-3xl flex-col items-stretch rounded-xl border border-t-0 border-black/25 bg-white p-2 pt-0">
        <UserLayoutLinks />
        {/* Here instead of as each page's loading.tsx: once shown, a loading
        state stays for 300 ms, while one that's the same across the pages
        isn't shown again when switching between them */}
        <Suspense
          fallback={
            <div className="flex h-full w-full items-center justify-center">
              <p className="text-sm text-gray-500">Loading...</p>
            </div>
          }
        >
          {children}
        </Suspense>
      </div>
    </div>
  );
}
