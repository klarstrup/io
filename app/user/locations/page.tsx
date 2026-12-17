import { authUser } from "../../../auth";
import { SignIn } from "../../../components/SignIn";
import UserStuffLocations from "../../../components/UserStuffLocations";

export default async function UserLocationsPage() {
  if (!(await authUser())) return <SignIn />;

  return <UserStuffLocations />;
}
