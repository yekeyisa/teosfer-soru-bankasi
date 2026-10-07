"use client";

import type { ComponentProps } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

type Props = ComponentProps<typeof Link>;

export default function InfoLink({ href, ...props }: Props) {
  const pathname = usePathname();
  const target =
    pathname?.startsWith("/panel/bilgiler/") &&
    typeof href === "string" &&
    href.startsWith("/marketing/")
      ? href.replace(/^\/marketing\//, "/panel/bilgiler/")
      : href;

  return <Link href={target} {...props} />;
}
