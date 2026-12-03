export type PracticeAdapter = {
  read: () => unknown | Promise<unknown>;
  restore: (data: unknown) => void | Promise<void>;
  reset: () => void | Promise<void>;
};

export const practiceFileLimit = 4 * 1024 * 1024;
