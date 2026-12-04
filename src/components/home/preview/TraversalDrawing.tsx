import { treeTraversalEngine } from "@/lib/experiments/treeTraversal";

export function TraversalDrawing() {
  const config = treeTraversalEngine.preset(0);
  const trace = treeTraversalEngine
    .run(config)
    .traversals.find((t) => t.order === "preorder")!;
  const points = [
    [284, 55],
    [152, 164],
    [431, 164],
    [76, 280],
    [221, 280],
    [369, 280],
    [506, 280],
  ];
  return (
    <figure
      className="v41-tree"
      aria-label={"二叉树先序遍历，访问顺序 " + trace.values.join("、")}
    >
      <figcaption>
        <span>数据结构与算法</span>
        <b>二叉树遍历</b>
      </figcaption>
      <svg viewBox="0 0 580 352" role="img" aria-label="根节点 4 分出左右子树">
        <defs>
          <radialGradient id="v41-node" cx=".35" cy=".2" r=".9">
            <stop stopColor="#404143" />
            <stop offset=".55" stopColor="#222325" />
            <stop offset="1" stopColor="#131416" />
          </radialGradient>
        </defs>
        {[0, 1, 2].map((d) => (
          <g key={d}>
            <path
              d={`M24 ${points[2 ** d - 1][1]} H555`}
              stroke="#363739"
              strokeDasharray="2 7"
            />
            <text
              x="4"
              y={points[2 ** d - 1][1] + 4}
              fill="#919193"
              fontSize="12"
              fontFamily="monospace"
            >
              {d}
            </text>
          </g>
        ))}
        {config.nodes.map((value, i) => {
          if (!i || value === null) return null;
          const [x, y] = points[i],
            [px, py] = points[Math.floor((i - 1) / 2)];
          return (
            <path
              key={i}
              d={`M${px} ${py} C${px} ${py + 55} ${x} ${y - 56} ${x} ${y}`}
              fill="none"
              stroke={i === 1 || i === 3 ? "#d5d5d6" : "#7d7e80"}
              strokeWidth="1.65"
            />
          );
        })}
        {trace.steps.map(({ node }, i) => {
          const [x, y] = points[node];
          return (
            <g key={node} transform={`translate(${x} ${y})`}>
              <circle
                r="25"
                fill="url(#v41-node)"
                stroke={node === 0 ? "#e5e5e5" : "#898a8c"}
                strokeWidth="1.2"
              />
              <text
                y="8"
                textAnchor="middle"
                fill="#f1f1f1"
                fontSize="24"
                fontFamily="ui-monospace,Consolas,monospace"
              >
                {config.nodes[node]}
              </text>
              <text
                x="31"
                y="-20"
                fill="#b1b1b2"
                fontSize="11"
                fontFamily="monospace"
              >
                {String(i + 1).padStart(2, "0")}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="v41-order">
        <span>先序遍历</span>
        <samp>{trace.values.join(" → ")}</samp>
      </div>
    </figure>
  );
}
