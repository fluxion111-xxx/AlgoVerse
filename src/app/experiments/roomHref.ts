export function roomHref(space: string, task?: string, topic?: string) {
  const path = "/experiments/room/" + encodeURIComponent(space) + (task ? "/" + encodeURIComponent(task) : "");
  const query = new URLSearchParams();
  if (topic) query.set("topic", topic);
  return query.size ? path + "?" + query : path;
}
