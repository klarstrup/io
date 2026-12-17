import type { Route } from "next";
import { Modal, ModalSheet } from "../../../../components/Modal";

export function WorkoutModal<R extends string>({
  dismissTo,
  children,
}: {
  dismissTo?: Route<R>;
  children: React.ReactNode;
}) {
  return (
    <Modal dismissTo={dismissTo}>
      <ModalSheet>{children}</ModalSheet>
    </Modal>
  );
}
