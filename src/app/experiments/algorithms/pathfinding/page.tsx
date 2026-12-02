import OldLab from "../../[course]/[experiment]/page";
export default function OldPathfinding({searchParams}:{searchParams:Promise<Record<string,string|string[]>>}) {
  return OldLab({params:Promise.resolve({course:"algorithms",experiment:"pathfinding"}),searchParams});
}
