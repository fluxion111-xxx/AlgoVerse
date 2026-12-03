export const caseLevels = { 入门: "Beginner", 基础: "Foundational", 进阶: "Intermediate", 高级: "Advanced" } as const;
export type CaseLevel = keyof typeof caseLevels;
