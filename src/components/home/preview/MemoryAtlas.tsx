import { courseReadings } from "@/lib/courseReadings";

// Sv39 with a base-page leaf. A table contains 512 eight-byte entries.
// The sample address is decomposed here so the cells and printed selectors agree.
const va = 0x12234d30a8;
const indexes = [30, 21, 12].map((shift) => Math.floor(va / 2 ** shift) % 512);
const offset = va % 4096,
  frame = 0x81c30;
const hex = (n: number, padding = 3) =>
  n.toString(16).toUpperCase().padStart(padding, "0");
const layerY = [103, 188, 273];
const pt = (col: number, row: number, level: number) => [
  158 + col * 6.55 - row * 6.0,
  layerY[level] + col * 1.04 + row * 2.87,
];
const corner = (col: number, row: number, i: number) =>
  pt(col, row, i).join(",");
function sheet(i: number) {
  const idx = indexes[i],
    c = idx % 32,
    r = Math.floor(idx / 32);
  const path = [
    corner(0, 0, i),
    corner(32, 0, i),
    corner(32, 16, i),
    corner(0, 16, i),
  ].join(" ");
  const [rightX, rightY] = pt(32, 9, i),
    [x, y] = pt(c + 0.5, r + 0.5, i);
  return (
    <g key={i} className={"atlas-level atlas-level-" + i}>
      <polygon
        points={path}
        fill="#0f1011"
        transform="translate(0 4)"
        stroke="#747678"
        strokeWidth=".9"
      />
      <polygon
        points={path}
        fill="url(#atlas-surface)"
        stroke="#c0c3c4"
        strokeWidth="1.05"
      />
      {Array.from({ length: 31 }, (_, n) => (
        <path
          key={"c" + n}
          d={`M${corner(n + 1, 0, i)} L${corner(n + 1, 16, i)}`}
          stroke={n % 4 === 3 ? "#8c8f90" : "#676a6c"}
          strokeWidth={n % 4 === 3 ? ".75" : ".5"}
        />
      ))}
      {Array.from({ length: 15 }, (_, n) => (
        <path
          key={"r" + n}
          d={`M${corner(0, n + 1, i)} L${corner(32, n + 1, i)}`}
          stroke="#777a7c"
          strokeWidth=".56"
        />
      ))}
      <polygon
        points={[
          corner(0, r, i),
          corner(32, r, i),
          corner(32, r + 1, i),
          corner(0, r + 1, i),
        ].join(" ")}
        fill="#b2c3bf"
        opacity=".24"
      />
      <polygon
        points={[
          corner(c, 0, i),
          corner(c + 1, 0, i),
          corner(c + 1, 16, i),
          corner(c, 16, i),
        ].join(" ")}
        fill="#c1c8c7"
        opacity=".18"
      />
      <polygon
        points={[
          corner(c, r, i),
          corner(c + 1, r, i),
          corner(c + 1, r + 1, i),
          corner(c, r + 1, i),
        ].join(" ")}
        fill="#97cec6"
        stroke="#b0e0d9"
        strokeWidth=".8"
      />
      <path
        className="atlas-signal"
        d={`M${x} ${y} V${y - 14} L${rightX + 40} ${rightY - 14} H407`}
        stroke="#a9c0bb"
        fill="none"
        strokeWidth="1.15"
      />
      <circle cx={x} cy={y} r="2.4" fill="#b3dbd6" />
      {i < 2 && (
        <g>
          <path
            d={`M${x} ${y + 3} V${y + 12} L${x - 25} ${y + 25} V${layerY[i + 1] + 15} L${pt(3, 3, i + 1).join(",")}`}
            fill="none"
            stroke="#9dc9c0"
            strokeWidth="1.25"
            strokeDasharray="3 2"
          />
          <text x="414" y={rightY + 23} className="atlas-micro" fill="#929c9c">
            V=1 · R/W/X=0
          </text>
        </g>
      )}
      {i === 2 && (
        <text x="414" y={rightY + 23} className="atlas-micro" fill="#a9b6b4">
          V=1 · R=1
        </text>
      )}
      <text x="417" y={rightY - 12} fill="#e1e2e3" className="atlas-index">
        VPN[{2 - i}]
      </text>
      <text x="417" y={rightY + 7} fill="#a3a8aa" className="atlas-small">
        0x{hex(idx)}
      </text>
      <text x="40" y={layerY[i] + 33} className="atlas-small" fill="#b1b5b6">
        L{2 - i}
      </text>
    </g>
  );
}
export function MemoryAtlas() {
  const reading = courseReadings.find(
    (r) => r.unit === "operating-systems/memory-management/address-translation",
  );
  return (
    <figure
      className="memory-atlas"
      aria-label="rCore 第四章，Sv39 三级页表。三层页表依次选择页表项，页内偏移保持不变。"
    >
      <div className="atlas-leaves">
        <div className="atlas-leaf-back">
          <span>操作系统 · 地址空间</span>
          <code>satp.PPN</code>
        </div>
        <div className="atlas-leaf-mid">
          <span>虚拟地址格式</span>
          <code>VPN[2] / VPN[1] / VPN[0] / OFFSET</code>
        </div>
        <div className="atlas-folio">
          <header>
            <div>
              <small>计算机体系结构 / 内存管理</small>
              <b>Sv39 地址翻译</b>
            </div>
            <code>
              RISC-V
              <br />
              RV64
            </code>
          </header>
          <svg
            viewBox="0 0 518 395"
            role="img"
            aria-label="每级页表含 512 项，每项 8 字节。图中亮点给出本次查询索引。"
          >
            <defs>
              <linearGradient id="atlas-surface" x1="0" y1="0" x2=".96" y2=".8">
                <stop stopColor="#585b5e" />
                <stop offset=".48" stopColor="#35383b" />
                <stop offset="1" stopColor="#25282a" />
              </linearGradient>
            </defs>
            <text className="atlas-small" x="22" y="23" fill="#aab0b3">
              VA · 0x{hex(va)}
            </text>
            {[9, 9, 9, 12].map((bits, i) => {
              const left = 23 + i * 113;
              return (
                <g key={i}>
                  <path
                    d={`M${left} 46v-6h104v6`}
                    fill="none"
                    stroke="#737779"
                  />
                  <text
                    x={left + 3}
                    y="62"
                    className="atlas-small"
                    fill="#d1d4d5"
                  >
                    {i === 3 ? "OFFSET" : "VPN[" + (2 - i) + "]"}
                  </text>
                  <text
                    x={left + 82}
                    y="62"
                    className="atlas-micro"
                    fill="#a6aaab"
                  >
                    {bits}b
                  </text>
                </g>
              );
            })}
            <path d="M28 85 H490" stroke="#4a4d4e" strokeDasharray="1 4" />
            {layerY.map((_, i) => sheet(i))}
            <path d="M75 361h199m-199-3v6m199-6v6" stroke="#9c9e9f" />
            <text x="96" y="381" className="atlas-small" fill="#b3b7b8">
              512 PTE × 8 B = 4 KiB
            </text>
          </svg>
          <footer>
            <span>
              叶项 PPN <b>0x{hex(frame)}</b>
            </span>
            <span>
              物理地址 <b>0x{hex(frame * 4096 + offset)}</b>
            </span>
          </footer>
        </div>
      </div>
      <figcaption>
        <span>操作系统 · 内存管理</span>
        <b>
          {reading?.source === "rcore-tutorial-book"
            ? "rCore Tutorial Book · 第四章"
            : "Sv39 多级页表"}
        </b>
      </figcaption>
    </figure>
  );
}
