import { nativeCaseLibrary } from "./nativeCaseLibrary";
import { programLevel } from "./nativePrograms";
import { graphicsTrack } from "./advancedGraphics";
import type { CaseLevel } from "./caseLevels";

const published = new Map(nativeCaseLibrary.map(item=>[item.id,item]));

export function labCaseLevel(space: string, id: string, relatedDifficulty?: string): CaseLevel {
  const level = published.get(id)?.level;
  if (level) return level;
  if (space === "programming") return programLevel(id);
  if (space === "graphics") {
    const track = graphicsTrack(id);
    return track === "principles" ? "基础" : track === "advanced" ? "进阶" : "高级";
  }
  if (relatedDifficulty === "拓展") return "高级";
  return relatedDifficulty === "进阶" ? "进阶" : "基础";
}
