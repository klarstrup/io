"use client";
import { Suspense } from "react";
import JournalEntryModal from "../../../JournalEntryModal";
import { Modal } from "../../../Modal";

/**
 * For this to open without a request, it's a client component, and not an
 * intercepting route, which Next.js always asks the server for
 */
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
