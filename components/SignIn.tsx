/** In place of what's only there for somebody signed in */
export const SignIn = () => (
  <div className="text-sm">
    {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
    <a href="/api/auth/signin" className="font-semibold underline">
      Sign in
    </a>{" "}
    to see this
  </div>
);
