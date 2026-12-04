"use client";
import { LocalIcon as Icon } from "@/components/LocalIcon";

export function CatalogIcon({ icon, width }: { icon: string; width: number }) {
  return <Icon icon={icon} width={width} aria-hidden="true" />;
}
