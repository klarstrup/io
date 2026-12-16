import { Suspense } from "react";
import JournalEntryModal from "../../../JournalEntryModal";
import { Modal } from "../../../Modal";

export default function DiaryEntryPage({
  params,
}: PageProps<"/diary/entries/[...entryId]">) {
  return (
    <Modal>
      {/* Reads the params in here, as the rest is the same for every entry */}
      <Suspense fallback={<div>Loading...</div>}>
        <JournalEntryModal params={params} />
      </Suspense>
    </Modal>
  );
}
