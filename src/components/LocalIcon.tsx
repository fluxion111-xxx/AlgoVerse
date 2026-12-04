"use client";

import { Icon, type IconifyIcon, type IconProps } from "@iconify/react";
import lucideData from "./lucide-icons.json";

const lucide: Readonly<Record<string, IconifyIcon>> = lucideData;

export function LocalIcon({ icon, ...props }: IconProps) {
  if (typeof icon === "string" && icon.startsWith("lucide:")) {
    const name = icon.slice("lucide:".length);
    if (Object.hasOwn(lucide, name)) icon = lucide[name];
  }
  return <Icon {...props} icon={icon} />;
}
