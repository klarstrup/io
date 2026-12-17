import { Suspense } from "react";
import { Modal, ModalSheet } from "../../../../components/Modal";
import DiaryLocation from "./DiaryLocation";

export default function DiaryLocationModal(
  props: PageProps<"/diary/locations/[locationId]">,
) {
  return (
    <Modal>
      <ModalSheet className="max-w-2xl">
        <Suspense fallback="Loading...">
          <DiaryLocationFromParams {...props} />
        </Suspense>
      </ModalSheet>
    </Modal>
  );
}

async function DiaryLocationFromParams({
  params,
}: PageProps<"/diary/locations/[locationId]">) {
  return <DiaryLocation locationId={(await params).locationId} />;
}
