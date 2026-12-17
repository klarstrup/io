"use client";
import { useActionState } from "react";
import { updateUserTimeZone } from "../app/diary/actions";
import { FieldSetX, FieldSetY } from "./FieldSet";
import { SaveButton } from "./FormButtons";

export function UserStuffTimeZoneForm({
  timeZone,
}: {
  timeZone: string | null | undefined;
}) {
  // The form goes back to its default values once it's submitted
  const [{ typed, error }, save, isSaving] = useActionState(
    async (
      _previous: { typed: string; error: string | null },
      formData: FormData,
    ) => {
      const typed = formData.get("timeZone") as string;
      try {
        return { typed, ...(await updateUserTimeZone(typed)) };
      } catch (error) {
        console.error("Failed to save time zone:", error);
        return { typed, error: "Couldn’t save, try again" };
      }
    },
    { typed: timeZone ?? "", error: null },
  );

  return (
    <FieldSetX legend="Settings">
      <form action={save} className="flex flex-col items-start gap-1.5">
        <div className="grid grid-cols-2 gap-1.5">
          <FieldSetY legend="Time Zone">
            <input
              type="text"
              name="timeZone"
              defaultValue={typed}
              className="flex-1 border-b-2 border-gray-200 focus:border-gray-500"
            />
          </FieldSetY>
        </div>
        {error ? (
          <div role="alert" className="text-xs text-red-600">
            {error}
          </div>
        ) : null}
        <SaveButton disabled={isSaving} />
      </form>
    </FieldSetX>
  );
}
