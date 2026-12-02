"use client";
import { Icon } from "@iconify/react";

export function CatalogIcon({ icon, width }: { icon: string; width: number }) {
  return <Icon icon={icon} width={width} aria-hidden="true" />;
}
