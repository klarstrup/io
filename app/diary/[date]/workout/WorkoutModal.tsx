import type { Route } from "next";
import { Modal } from "../../../../components/Modal";

export function WorkoutModal<R extends string>({
  dismissTo,
  children,
}: {
  dismissTo?: Route<R>;
  children: React.ReactNode;
}) {
  return (
    <Modal dismissTo={dismissTo}>
      <div className="h-screen w-full max-w-3xl overflow-auto overscroll-contain rounded-xl bg-white p-2 shadow-xl shadow-black/50">
        {children}
        <div className="opacity-0 select-none">
          afgaisdfuh afgaisdfuh afgaisdfuh afgaisdfuh afgaisdfuh afgaisdfuh
          afgaisdfuh afgaisdfuh afgaisdfuh afgaisdfuh afgaisdfuh afgaisdfuh
          afgaisdfuh afgaisdfuh afgaisdfuh afgaisdfuh afgaisdfuh afgaisdfuh
          afgaisdfuh afgaisdfuh
        </div>
      </div>
    </Modal>
  );
}
