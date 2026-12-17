"use client";
import { Suspense } from "react";
import JournalEntryModal from "../../../JournalEntryModal";
import { Modal } from "../../../../../components/Modal";

/**
 * For this to open without a request, it's a client component, and not an
 * intercepting route, which Next.js always asks the server for
 */
export default function DiaryEntryPage({
  params,
}: PageProps<"/diary/entries/[...entryId]">) {
  return (
    <Modal>
      <div className="max-w-[min(36rem,90vw)] min-w-[min(20rem,90vw)] overflow-y-auto overscroll-contain rounded-xl bg-white p-5 font-medium shadow-xl shadow-black/50">
        {/* Reads the params in here, as the rest is the same for every entry */}
        <Suspense fallback={<div>Loading...</div>}>
          <JournalEntryModal params={params} />
        </Suspense>
      </div>
    </Modal>
  );
}
