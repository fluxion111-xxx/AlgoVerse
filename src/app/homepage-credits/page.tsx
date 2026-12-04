import type { Metadata } from "next";
import { SiteIcon } from "@/components/SiteIcon";
import "../home-laboratory.css";

export const metadata: Metadata = { title: "素材来源与授权｜智算万象" };

const sources = [
  { name: "Circuit Board", use: "Benny Weimer 的主板。首页将散热组件独立出来。", demo: "https://polyhaven.com/a/circuit_board", license: "CC0 1.0", notice: "https://polyhaven.com/license" },
  { name: "Studio Small 09", use: "Sergej Majboroda 的摄影棚环境光。", demo: "https://polyhaven.com/a/studio_small_09", license: "CC0 1.0", notice: "https://polyhaven.com/license" },
  { name: "Three.js", use: "加载 GLB、HDRI 和压缩网格。", demo: "https://threejs.org/examples/webgl_loader_gltf.html", license: "MIT", notice: "/home-licenses/three.txt" },
  { name: "GSAP ScrollTrigger", use: "滚动推动镜头与散热器。", demo: "https://gsap.com/docs/v3/Plugins/ScrollTrigger/", license: "GSAP Standard License", notice: "https://gsap.com/standard-license/" },
  { name: "Magic UI Animated Beam", use: "连接课程、实验和阿洛的入口。", demo: "https://magicui.design/docs/components/animated-beam", license: "MIT", notice: "/home-licenses/magic-ui.txt" },
  { name: "Motion", use: "驱动助教区的连接线路。", demo: "https://motion.dev/docs/react-animation", license: "MIT", notice: "/home-licenses/motion.txt" },
  { name: "Lucide / Iconify", use: "提供导航和操作图标。", demo: "https://icon-sets.iconify.design/lucide/", license: "ISC / Feather MIT", notice: "/home-licenses/lucide.txt" },
] as const;

export default function HomepageCredits() {
  return <main className="av-home av-credits">
    <div className="av-wrap">
      <a className="av-text-link" href="/">返回首页</a>
      <h1>素材来源与授权</h1>
      <ul>
        {sources.map(({ name, use, demo, license, notice }) => <li key={name}>
          <h2><a className="av-text-link" href={demo}>{name} <SiteIcon name="arrow-up-right" size={16} /></a></h2>
          <p>{use}</p>
          <a className="av-text-link" href={notice}>{license}</a>
        </li>)}
      </ul>
      <p>静态图取自同一三维场景。SQL 来自原有实验。</p>
    </div>
  </main>;
}
