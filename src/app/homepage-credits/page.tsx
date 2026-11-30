import type { Metadata } from "next";
import { cinemaAssetBase, cinemaRoot, cinemaScenes, cinemaVisuals } from "@/lib/cinemaHome";
import { inventory } from "../../../prototype-v2/dist/cinema/media/visual-audit.json";

export const metadata: Metadata = { title: "素材来源与授权｜智算万象" };

const assets = new Set([...cinemaScenes.map(({ url }) => url), `${cinemaRoot}/media/collaboration.webp`,
  `${cinemaVisuals}/cs-study.webp`, `${cinemaVisuals}/merge-runs.svg`]);

export default function HomepageCredits() {
  return <main className="cinema-home">
    <link rel="stylesheet" href={`${cinemaRoot}/cinema.css`} precedence="cinema-home" />
    <div className="wrap" style={{ paddingBlock: "2rem", maxWidth: "60rem" }}>
      <a className="quiet-link" href="/">返回首页</a>
      <h1>素材来源与授权</h1>
      <ul>
        {inventory.filter(({ path }) => assets.has(`${cinemaAssetBase}/${path}`)).map(item => <li key={item.path}>
          <a href={item.source}>{item.title} · {item.author}</a>{" · "}
          {item.licenseUrl ? <a href={item.licenseUrl}>{item.license}</a> : item.license}
          <p>{item.changes}</p>
        </li>)}
      </ul>
      <p><a href={`${cinemaRoot}/vendor/NOTICE.txt`}>LiquidDistortion 集成说明</a>{" · "}
        <a href={`${cinemaRoot}/vendor/PIXI-LICENSE.txt`}>PixiJS 许可</a>{" · "}
        <a href={`${cinemaAssetBase}/vendor/motion-gallery/LICENSE.md`}>Motion 许可</a>{" · "}
        <a href={`${cinemaAssetBase}/assets/LICENSE-Lucide.txt`}>Lucide 图标许可</a></p>
    </div>
  </main>;
}
