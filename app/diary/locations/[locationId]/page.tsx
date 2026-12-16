import { Suspense } from "react";
import { Modal } from "../../../../components/Modal";
import DiaryLocation from "./DiaryLocation";

export default function DiaryLocationModal(
  props: PageProps<"/diary/locations/[locationId]">,
) {
  return (
    <Modal>
      <div className="h-screen w-full max-w-2xl overflow-auto overscroll-contain rounded-xl bg-white p-2 shadow-xl shadow-black/50">
        <Suspense fallback="Loading...">
          <DiaryLocationFromParams {...props} />
        </Suspense>
        <span className="opacity-0">
          x x x x x x x x x x x x x x x x x x x x x x x x x x x x x x x x x x x
          x x x x x x x x x x x x x x x x x x x x x x x x x x x x x x x x x x x
          x x
        </span>
      </div>
    </Modal>
  );
}

async function DiaryLocationFromParams({
  params,
}: PageProps<"/diary/locations/[locationId]">) {
  return <DiaryLocation locationId={(await params).locationId} />;
}
