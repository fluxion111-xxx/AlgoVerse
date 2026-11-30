export const cinemaAssetBase = "/cinema-assets";
export const cinemaRoot = `${cinemaAssetBase}/cinema`;
export const cinemaIcons = `${cinemaAssetBase}/assets/icons.svg`;
export const cinemaVisuals = `${cinemaAssetBase}/visual-assets`;

export const cinemaScenes = [
  { url: `${cinemaRoot}/media/frontier.webp`, name: "高性能计算", alt: "Frontier 超算的机柜与冷却管线", focalY: 0.53 },
  { url: `${cinemaRoot}/media/developer.webp`, name: "软件开发", alt: "开发者在多屏工作站查看代码", focalY: 0.43 },
  { url: `${cinemaRoot}/media/processor.webp`, name: "芯片与电路", alt: "计算机主板上的芯片和电路", focalY: 0.57 },
  { url: `${cinemaVisuals}/robotics.webp`, name: "机器人控制", alt: "工业设备上的白色机械臂", focalY: 0.47 },
] as const;
