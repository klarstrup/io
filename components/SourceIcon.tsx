import Image from "next/image";
import type { DataSource } from "../sources/dataSource";
import * as sourceIcons from "./source-icons/index";

/** The source's own app icon */
export const SourceIcon = ({
  source,
  size = 28,
}: {
  source: DataSource;
  size?: number;
}) => (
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
