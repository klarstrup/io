"use client";
import {
  type ReactNode,
  type Ref,
  useRef,
  useState,
  useTransition,
} from "react";
import { useInView } from "../hooks";

const RETRY_DELAY = 5000;

export const LoadingArticle = ({ ref }: { ref?: Ref<HTMLElement> }) => (
  <article className="now" ref={ref}>
    <div className="content">
      We are <b>loading</b>
    </div>
  </article>
);

function LoadMore<Cursor>({
  children,
  initialCursor,
  loadMoreAction,
  params,
}: React.PropsWithChildren<{
  initialCursor: Cursor;
  loadMoreAction: (
    cursor: Cursor,
    params?: Record<string, string | string[]>,
  ) => Promise<readonly [ReactNode | null, Cursor | null]>;
  params?: Record<string, string | string[]>;
}>) {
  const [loadMoreNodes, setLoadMoreNodes] = useState<ReactNode[]>([]);
  const [cursor, setCursor] = useState<Cursor | null>(initialCursor);

  const [failures, setFailures] = useState(0);

  const isFetchingRef = useRef(false);
  // Pending until everything in the new part is ready to show, so the next one
  // isn't loaded before this one has taken up its space
  const [isPending, startTransition] = useTransition();

  const { ref } = useInView({
    // Load the next part a little ahead
    rootMargin: "25% 0px",
    onChange(inView) {
      if (!inView || isFetchingRef.current || isPending || cursor === null) {
        return;
      }

      isFetchingRef.current = true;
      void loadMoreAction(cursor, params)
        .then(([node, nextCursor]) =>
          startTransition(() => {
            if (node !== null) setLoadMoreNodes((prev) => [...prev, node]);
            setCursor(nextCursor);
          }),
        )
        .catch((error: unknown) => {
          console.error(error);
          setTimeout(() => setFailures((prev) => prev + 1), RETRY_DELAY);
        })
        .finally(() => {
          isFetchingRef.current = false;
        });
    },
  });

  return (
    <>
      {children}
      {loadMoreNodes}
      {cursor !== null ? (
        // A new one after each part or failure, to find out if it's in view
        <LoadingArticle key={`${loadMoreNodes.length} ${failures}`} ref={ref} />
      ) : null}
    </>
  );
}

export default LoadMore;
