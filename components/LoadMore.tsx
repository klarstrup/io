"use client";
import { useMutation } from "@tanstack/react-query";
import {
  Component,
  type ReactNode,
  type Ref,
  useState,
  useTransition,
} from "react";
import { useEdgeLoader } from "../hooks/useEdgeLoader";

export const LoadingArticle = ({ ref }: { ref?: Ref<HTMLElement> }) => (
  <article className="now" ref={ref}>
    <div className="content">
      We are <b>loading</b>
    </div>
  </article>
);

/**
 * Keeps what's in view where it is while more is added in front of it, as
 * browsers do themselves, except at the very top
 */
class KeptInView extends Component<{ children: ReactNode }> {
  // Just before it's added: it may have been scrolled since that was loaded
  getSnapshotBeforeUpdate() {
    const element = document.elementFromPoint(
      window.innerWidth / 2,
      window.innerHeight / 2,
    );
    return element && { element, top: element.getBoundingClientRect().top };
  }
  componentDidUpdate(
    _props: unknown,
    _state: unknown,
    anchor: { element: Element; top: number } | null,
  ) {
    if (!anchor?.element.isConnected) return;
    // Whatever shift the browser hasn't already made up for
    window.scrollBy(0, anchor.element.getBoundingClientRect().top - anchor.top);
  }
  render() {
    return this.props.children;
  }
}

/**
 * Something that goes on past what's there, more of which is loaded as its end
 * is neared, like the diary's days are
 */
function LoadMore<Cursor>({
  children,
  initialCursor,
  loadMoreAction,
  params,
  before,
  quiet,
}: React.PropsWithChildren<{
  initialCursor: Cursor;
  loadMoreAction: (
    cursor: Cursor,
    params?: Record<string, string | string[]>,
  ) => Promise<readonly [ReactNode | null, Cursor | null]>;
  params?: Record<string, string | string[]>;
  /** For it to go on before what's there instead of after it */
  before?: boolean;
  /**
   * Without anything at the end while there's more, and nothing loaded before
   * it's scrolled, as in the diary
   */
  quiet?: boolean;
}>) {
  const [loadMoreNodes, setLoadMoreNodes] = useState<ReactNode[]>([]);
  const [cursor, setCursor] = useState<Cursor | null>(initialCursor);
  // For the hourglass to turn meanwhile, as it does for the diary's days, where
  // there's nothing at the end to say so
  const { mutateAsync: loadMore } = useMutation({
    mutationFn: (from: Cursor) => loadMoreAction(from, params),
  });
  // Pending until everything in the new part is ready to show, so the next one
  // isn't loaded before this one has taken up its space
  const [isPending, startTransition] = useTransition();

  const edgeRef = useEdgeLoader(
    (signal) =>
      isPending || cursor === null
        ? null
        : (quiet ? loadMore(cursor) : loadMoreAction(cursor, params)).then(
            ([node, nextCursor]) => {
              if (signal.aborted) return;

              startTransition(() => {
                if (node !== null) {
                  setLoadMoreNodes((nodes) =>
                    before ? [node, ...nodes] : [...nodes, node],
                  );
                }
                setCursor(nextCursor);
              });
            },
          ),
    {
      enabled: cursor !== null,
      // The timeline says that it's loading, so it is from the start, and as
      // far ahead as it was
      ...(quiet ? {} : { margin: "25%", waitsForInput: false }),
    },
  );
  const edge =
    cursor === null ? null : quiet ? (
      <div ref={edgeRef} />
    ) : (
      <LoadingArticle ref={edgeRef} />
    );

  return before ? (
    <KeptInView>
      {edge}
      {loadMoreNodes}
      {children}
    </KeptInView>
  ) : (
    <>
      {children}
      {loadMoreNodes}
      {edge}
    </>
  );
}

export default LoadMore;
