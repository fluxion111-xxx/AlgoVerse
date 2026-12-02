export function roomHref(space: string, task?: string, topic?: string) {
  const path = "/experiments/room/" + encodeURIComponent(space);
  const query = new URLSearchParams();
  if (task) query.set("task", task);
  if (topic) query.set("topic", topic);
  return query.size ? path + "?" + query : path;
}
