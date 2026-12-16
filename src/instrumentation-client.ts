import { beginRouteFeedback } from "@/lib/navigationFeedback";

export function onRouterTransitionStart(url: string, type: "push" | "replace" | "traverse") {
  beginRouteFeedback(url, type === "traverse");
}
