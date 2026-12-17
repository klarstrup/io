import Image from "next/image";
import type { DataSource } from "../sources/dataSource";
import { getSourceUrl } from "../sources/sourceUrl";
import type { UserDataSource } from "../sources/utils";
import * as sourceIcons from "./source-icons/index";

/** The source's own app icon, linking to the user's page at it if that's given */
export const SourceIcon = ({
  source,
  userDataSource,
  size = 28,
}: {
  source: DataSource;
  userDataSource?: UserDataSource;
  size?: number;
}) => {
  const icon = (
    <Image
      src={sourceIcons[source]}
      alt=""
      width={size}
      height={size}
      // They're already small
      unoptimized
      className="shrink-0 rounded-[22%]"
    />
  );
  const url = userDataSource && getSourceUrl(userDataSource);

  return url ? (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title={`Open ${new URL(url).hostname}`}
      className="shrink-0"
    >
      {icon}
    </a>
  ) : (
    icon
  );
};
