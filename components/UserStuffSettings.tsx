import { authUser } from "../auth";
import { SignOutButton } from "./SignOutButton";
import { UserStuffPosition } from "./UserStuffPosition";
import { UserStuffTimeZoneForm } from "./UserStuffTimeZoneForm";

export default async function UserStuffSettings() {
  const user = await authUser();

  return user ? (
    <div>
      <span>
        Hello, <strong>{user.name}</strong>
        <small>({user.email})</small>!
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img
          src={user.image || ""}
          className="h-6 max-h-6 w-6 max-w-6 rounded-full"
        />
      </span>
      <p>
        <SignOutButton />
      </p>
      <UserStuffTimeZoneForm timeZone={user.timeZone} />
      <UserStuffPosition />
    </div>
  ) : (
    <div>
      <span>Hello, stranger!</span>
      <p>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/api/auth/signin">Sign in</a>
      </p>
    </div>
  );
}
