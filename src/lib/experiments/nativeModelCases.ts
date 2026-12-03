import { learningEngineMigrations } from "./trainingDeepCases";

export const nativeModelCases = [
  { id:"pca-projection", space:"learning", view:"model-inspect", runtime:"AlgoVerse · Covariance eigendirection",
    title:"PCA 主方向与投影", english:"PCA directions and projections",
    description:"旋转手选轴，比较它与第一主轴保留的方差。移动样本点，观察两条轴怎样响应。",
    englishDescription:"Rotate a chosen axis and compare its retained variance with the first principal component. Move points and recheck.",
    topicIds:["pca-variance"], steps:["查看中心化后的样本点。","转动投影轴，比较保留方差。","移动样本，看主轴怎样改变。"],
    stepsEn:["Inspect the centered samples.","Rotate the projection axis and compare retained variance.","Move a sample and observe the principal direction."] },
  {
    id: "convolution-window", space: "learning", view: "model-inspect", runtime: "AlgoVerse · 1D cross-correlation",
    title: "卷积窗口、步幅与填充", english: "Convolution windows, stride and padding",
    description: "选中一个输出，查看它使用的输入格与核系数。改变步幅或补零，再观察输出。",
    englishDescription: "Select an output to follow its input window. Change the stride or zero padding and compare the output.",
    topicIds: ["convolution-output-shape", "convolution-receptive-field"],
    steps: ["选择第二个输出格。", "对照输入、核系数与逐项乘积。", "调大步幅，比较输出位置。"],
    stepsEn: ["Select the second output cell.", "Match each input with its kernel coefficient and product.", "Increase stride and compare the output positions."],
  },
  {
    id: "classification-threshold", space: "learning", path: learningEngineMigrations["classification-threshold"], runtime: "TensorFlow Playground · D3",
    title: "分类阈值与误报漏报", english: "Classification thresholds and errors",
    description: "训练后移动两条阈值线。对比留出集的误报和漏报。",
    englishDescription: "Train on one split, then compare two thresholds on held-out model scores.",
    topicIds: ["precision-recall", "confusion-matrix-miss-types", "anomaly-score-threshold"],
    steps: ["训练十轮，固定当前曲线。", "将阈值 B 向右拖动。", "查看哪些点跨过了阈值。", "阈值升高，通常漏报更多。"],
    stepsEn: ["Train ten epochs and pin a baseline.", "Move threshold B to the right.", "Compare false alarms, missed positives, and recall in both matrices."],
  },
] as const;
