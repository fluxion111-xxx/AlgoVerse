/** Studios that can verify generated drafts on the server using a bounded engine. */
export function canExecuteStudioDraft(space: string) {
  return space === "circuits" || space === "learning" || space === "compiler";
}
