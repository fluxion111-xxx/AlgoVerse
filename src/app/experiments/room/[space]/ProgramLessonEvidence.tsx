import type { ProgramResult } from "@/lib/experiments/programRunner";
import type { RoomLanguage } from "@/lib/experiments/roomLanguage";

export function ProgramLessonEvidence({ lesson, result, language }: {
  lesson?: string; result: ProgramResult; language: RoomLanguage;
}) {
  const en = language === "en";
  if (lesson === "python-exception-unwind" || lesson === "cpp-virtual-dispatch") {
    const exception = lesson === "python-exception-unwind";
    const frame = exception ? undefined : result.steps.find(step => step.frames[0]?.name.includes("::apply"));
    const items = exception ? result.stdout.trim().split("\n") : frame?.frames.map(item => item.name).reverse();
    if (!items?.length || items.length > 24 || items.some(item => !item.trim())) return null;
    const heading = exception ? (en ? "Events in execution order" : "本轮执行的事件顺序") : (en ? "Stack at the virtual call" : "派发时的真实调用栈");
    return <figure className="program-lesson-evidence" data-observed={exception?"unwind":"dispatch"}><figcaption>{heading}</figcaption>
      <ol className="program-life-events">{items.map((event,index)=><li key={index}><small>{index+1}</small><strong>{event}</strong></li>)}</ol>
    </figure>;
  }
  if (lesson === "c-string-terminator") {
    const dimensions = /^capacity (\d+) length (\d+)$/m.exec(result.stdout);
    const dump = /^bytes((?: \d+)+)$/m.exec(result.stdout);
    if (!dimensions || !dump) return null;
    const cells=dump[1].trim().split(" ").map(Number), length=Number(dimensions[2]);
    if (cells.length !== Number(dimensions[1]) || cells.length > 64 || cells.indexOf(0) !== length) return null;
    return <figure className="program-lesson-evidence" data-observed="string"><figcaption>{en ? "Bytes in the array" : "数组中的实际字节"}</figcaption>
      <ol className="program-byte-row">{cells.map((byte,index)=><li key={index} data-field={index>length ? "padding" : "byte"}>
        <small>{index} · {byte}</small><strong>{byte===0 ? "NUL" : byte>=32 && byte<127 ? String.fromCharCode(byte) : "·"}</strong>
      </li>)}</ol>
      <small>strlen · {length} / sizeof · {cells.length}</small>
    </figure>;
  }
  if (lesson === "python-nested-copy") {
    const row = result.steps.flatMap(step => step.frames).reverse().find(frame =>
      frame.variables.some(item => item.name === "copied_row" && item.address));
    const address = (name: string) => row?.variables.find(item => item.name === name)?.address;
    const a = address("original_row"), b = address("copied_row");
    if (!a || !b) return null;
    const shared = a === b;
    return <figure className="program-lesson-evidence" data-observed="alias">
      <figcaption>{en ? "Row references at the last measured step" : "末次采样的行对象"}</figcaption>
      <svg viewBox="0 0 510 100" role="img" aria-label={shared ? (en ? "Both names refer to the same list" : "两个名称指向同一列表") : (en ? "The names refer to separate lists" : "两个名称指向不同列表")}>
        <g stroke="currentColor" fill="none"><path d={`M 165 25 L 285 ${shared ? 44 : 25}`}/><path d={`M 165 73 L 285 ${shared ? 51 : 73}`}/></g>
        <g fill="currentColor" fontFamily="var(--av-font-mono)" fontSize="16"><text x="8" y="31">original_row</text><text x="8" y="79">copied_row</text></g>
        {(shared ? [{id:a,y:48}] : [{id:a,y:25},{id:b,y:73}]).map(({id,y}) => <g key={id}>
          <rect x="285" y={y-17} width="205" height="34" fill="none" stroke="currentColor"/><text x="299" y={y+5} fill="currentColor" fontFamily="var(--av-font-mono)" fontSize="14">{id}</text>
        </g>)}
      </svg>
    </figure>;
  }
  if (lesson === "cpp-scope-destruction") {
    const events = result.stdout.trim().split("\n");
    if (!events.length || events.length > 30 || !events.every(entry => /^(?:(?:construct|destroy) \d+|checkpoint)$/.test(entry))) return null;
    return <figure className="program-lesson-evidence" data-observed="lifetime"><figcaption>{en ? "Events in program output" : "本轮输出的对象事件"}</figcaption>
      <ol className="program-life-events">{events.map((event, index) => {
        const [action, id] = event.split(" ");
        const label = action === "checkpoint" ? (en ? "Checkpoint" : "检查点") : action === "construct" ? (en ? "Construct" : "构造") : (en ? "Destroy" : "析构");
        return <li key={index} data-event={event}><small>{index + 1}</small><strong>{label} {id}</strong></li>;
      })}</ol>
    </figure>;
  }
  if (lesson === "c-struct-array-stride") {
    const offsets = /^offsets tag=(\d+) count=(\d+) flag=(\d+)$/m.exec(result.stdout);
    const widths = /^widths tag=(\d+) count=(\d+) flag=(\d+)$/m.exec(result.stdout);
    const layout = /^size=(\d+) stride=(\d+)$/m.exec(result.stdout);
    if (!offsets || !widths || !layout) return null;
    const size = Number(layout[1]);
    if (size < 1 || size > 64) return null;
    const cells = Array<string>(size).fill("");
    for (const [index, name] of ["tag", "count", "flag"].entries()) {
      const start = Number(offsets[index+1]), width = Number(widths[index+1]);
      if (!width || start + width > size || cells.slice(start, start+width).some(Boolean)) return null;
      cells.fill(name, start, start+width);
    }
    const padding = en ? "Padding" : "填充";
    return <figure className="program-lesson-evidence" data-observed="layout">
      <figcaption>{en ? "Bytes in one record" : "一个记录中的字节"} · {size} B</figcaption>
      <ol className="program-byte-row">{cells.map((field, index) => <li key={index} data-field={field || "padding"}><small>{index}</small><span>{field || padding}</span></li>)}</ol>
      <small>{en ? "Measured array stride" : "数组实测步长"} · {layout[2]} B</small>
    </figure>;
  }
  return null;
}
