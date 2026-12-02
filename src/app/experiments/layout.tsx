import type { ReactNode } from "react";
import "./notebook.css";
export default function ExperimentsLayout({ children }: { children: ReactNode }) {
  return <div className="lab-notebook">{children}</div>;
}
