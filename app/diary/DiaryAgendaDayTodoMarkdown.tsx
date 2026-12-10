import { Children } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { GQTodo, TodoInput } from "../../graphql.generated/graphql";

export function DiaryAgendaDayTodoMarkdown({
  todo,
  onUpdateTodo,
}: {
  todo: GQTodo;
  onUpdateTodo?: (updatedTodo: TodoInput) => Promise<unknown>;
}) {
  return (
    <div
      data-markdown-wrapper
      className="prose prose-sm prose-ul:m-0 prose-p:m-0 prose-li:m-0 prose-headings:mb-0 max-w-full wrap-break-word text-black select-none [&_.contains-task-list]:flex [&_.contains-task-list]:list-none [&_.contains-task-list]:flex-col [&_.contains-task-list]:gap-1 [&_.contains-task-list]:p-0 [&_.task-list-item]:flex [&_.task-list-item]:items-center [&_.task-list-item]:gap-1.5 [&_.task-list-item]:pl-0 [&_.task-list-item]:leading-tight [&_.task-list-item-contents]:border-b [&_.task-list-item-contents]:border-dashed [&_.task-list-item-contents]:border-amber-600/25 [&_h1]:text-[1rem] [&_h1]:leading-relaxed [&_h1]:font-medium"
    >
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{
          a({ node: _node, ...props }) {
            return (
              <a
                {...props}
                className="text-amber-600 hover:text-amber-700"
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  e.stopPropagation();
                }}
              />
            );
          },
          ul({ node: _node, ...props }) {
            if (props.className?.includes("contains-task-list")) {
              return (
                <ul {...props} className={`${props.className} pb-1!`}>
                  {props.children}
                  {/* magic input to add more tasks */}
                  {!todo.completed ? (
                    <li
                      key="new-todo-task-list-item"
                      className="task-list-item"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={false}
                        readOnly
                        className="opacity-50"
                      />
                      <span className="task-list-item-contents">
                        <input
                          type="text"
                          name="new-todo-task-list-item"
                          placeholder="Add item..."
                          className="w-full border-0! focus:outline-0!"
                          onBlur={(e) => {
                            e.preventDefault();
                            const newTaskSummary = e.currentTarget.value.trim();
                            if (newTaskSummary) {
                              void onUpdateTodo?.({
                                summary: `${todo.summary || ""}\n- [ ] ${newTaskSummary}`,
                              });
                              e.currentTarget.value = "";
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              const newTaskSummary =
                                e.currentTarget.value.trim();
                              if (newTaskSummary) {
                                // The input itself is replaced by the update
                                const markdownContainer =
                                  e.currentTarget.closest(
                                    "div[data-markdown-wrapper]",
                                  );
                                void onUpdateTodo?.({
                                  summary: `${todo.summary || ""}\n- [ ] ${newTaskSummary}`,
                                }).then(async () => {
                                  await new Promise(
                                    (resolve) => setTimeout(resolve, 250), // lol
                                  );
                                  markdownContainer
                                    ?.querySelector<HTMLInputElement>(
                                      "[name=new-todo-task-list-item]",
                                    )
                                    ?.focus();
                                });
                                e.currentTarget.value = "";
                              }
                            }
                          }}
                        />
                      </span>
                    </li>
                  ) : null}
                </ul>
              );
            }
            return <ul {...props} />;
          },
          li({ node: _node, ...props }) {
            const isTaskItem = props.className?.includes("task-list-item");
            if (isTaskItem) {
              // eslint-disable-next-line @eslint-react/no-children-to-array
              const [checkbox, ...restChildren] = Children.toArray(
                props.children,
              );
              return (
                <li {...props}>
                  {checkbox}
                  <span className="task-list-item-contents flex-1">
                    {restChildren}
                  </span>
                </li>
              );
            }
            return <li {...props} />;
          },
          input({ node: _node, ...props }) {
            if (props.type === "checkbox") {
              return (
                <input
                  {...props}
                  disabled={false}
                  onChange={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    const checked = e.currentTarget.checked;
                    const markdownContainer = e.currentTarget.closest(
                      "div[data-markdown-wrapper]",
                    );
                    const checkboxes =
                      markdownContainer?.querySelectorAll<HTMLInputElement>(
                        'input[type="checkbox"]:not([readOnly])',
                      );
                    const thisCheckboxIndex = Array.from(
                      checkboxes || [],
                    ).indexOf(e.currentTarget);

                    // find the nth checkbox in the todo summary and toggle it
                    let checkBoxInSummaryIterator = -1;
                    const newSummary = todo.summary
                      ?.split("\n")
                      .map((line) => {
                        if (line.match(/^\s*[-*+]\s+\[.\]/)) {
                          checkBoxInSummaryIterator += 1;
                          if (checkBoxInSummaryIterator === thisCheckboxIndex) {
                            // toggle this line
                            if (checked) {
                              return line.replace(
                                /^(\s*[-*+]\s+)\[ \]/,
                                "$1[x]",
                              );
                            } else {
                              return line.replace(
                                /^(\s*[-*+]\s+)\[x\]/,
                                "$1[ ]",
                              );
                            }
                          }
                        }

                        return line;
                      })
                      .join("\n");

                    const allChecked =
                      checkboxes &&
                      Array.from(checkboxes).every(
                        (cb, idx) =>
                          (idx === thisCheckboxIndex && checked) ||
                          (idx !== thisCheckboxIndex && cb.checked),
                      );

                    void onUpdateTodo?.({
                      completed: allChecked ? new Date() : null,
                      summary: newSummary,
                    });
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                  }}
                />
              );
            }
            return <input {...props} />;
          },
        }}
      >
        {todo.summary
          ?.split("\n")
          .map((line, index) =>
            !line.startsWith("#") && !index ? "# " + line : line,
          )
          ?.join("\n\n")}
      </Markdown>
    </div>
  );
}
