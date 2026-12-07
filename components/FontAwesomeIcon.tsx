import type { IconDefinition } from "@fortawesome/free-solid-svg-icons";

/**
 * Renders a FontAwesome icon definition as the same SVG that
 * @fortawesome/react-fontawesome does, without its runtime. Its styles are in
 * app/page.css.
 */
export function FontAwesomeIcon({
  icon: { prefix, iconName, icon },
  size,
  className,
}: {
  icon: IconDefinition;
  size?: "lg";
  className?: string;
}) {
  const [width, height, , , pathData] = icon;
  return (
    <svg
      data-prefix={prefix}
      data-icon={iconName}
      className={[
        "svg-inline--fa",
        `fa-${iconName}`,
        className,
        size && `fa-${size}`,
      ]
        .filter(Boolean)
        .join(" ")}
      role="img"
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
    >
      {typeof pathData === "string" ? (
        <path fill="currentColor" d={pathData} />
      ) : (
        pathData.map((d, i) => (
          <path
            // eslint-disable-next-line @eslint-react/no-array-index-key
            key={i}
            fill="currentColor"
            className={i ? "fa-primary" : "fa-secondary"}
            opacity={i ? undefined : 0.4}
            d={d}
          />
        ))
      )}
    </svg>
  );
}
