import type { NativeCase } from "./nativeCaseLibrary";

type Text = readonly [zh: string, en: string];
type Setup = Record<string, string | number | boolean>;
type Training = {
  id: string; title: Text; goal: Text; steps: readonly Text[];
  topic: string; settings: Setup; advanced?: boolean; evaluation?: string;
};

const cases: Training[] = [
  {
    id: "train-depth-width", title: ["等容量下的深度与宽度", "Depth and width at similar capacity"],
    goal: ["对比相近参数量的两张网。", "Compare networks with similar parameter counts."],
    topic: "nonlinear-activation", advanced: true,
    settings: { dataset: "spiral", networkShape: "8", learningRate: 0.1 },
    steps: [
      ["先训练单层八节点网络。", "Train the single hidden layer with eight units."],
      ["换成两层，各三个节点。", "Train two hidden layers with three units each."],
      ["数参数，再比弯曲边界。", "Count 33 versus 25 trainable parameters. Compare boundaries and test loss at equal epochs."],
    ],
  },
  {
    id: "train-ring-capacity", title: ["绕不过圆环的窄网络", "When a narrow network underfits a ring"],
    goal: ["找出一道直切留下的错点。", "Identify errors left by a single learned cut."],
    topic: "nonlinear-activation",
    settings: { dataset: "circle", networkShape: "1", activation: "relu" },
    steps: [
      ["训练后标记错分的圆环点。", "Train and identify misclassified ring points."],
      ["把隐藏层从一格加到六格。", "Grow the hidden layer from one to six units."],
      ["确认训练和测试是否同降。", "Check whether train and test losses both fall."],
      ["低容量会同时限制两组。", "Low capacity can limit the fit on both splits."],
    ],
  },
  {
    id: "train-spiral-boundary", title: ["追踪螺旋的局部折线", "Following a spiral through local boundaries"],
    goal: ["用隐藏节点解释边界折弯。", "Explain bends using the hidden-node maps."],
    topic: "nonlinear-activation", advanced: true,
    settings: { dataset: "spiral", networkShape: "6,6,4", activation: "relu", learningRate: 0.1 },
    steps: [
      ["训练后悬停两个隐藏节点。", "Train, then hover over two hidden nodes."],
      ["跟踪各自激活的地图区域。", "Trace each node’s active region in the heatmap."],
      ["手调一条输出权重再看。", "Edit one outgoing weight and inspect the altered boundary."],
      ["多块局部区域拼成边界。", "Their combined regions shape the final boundary."],
    ],
  },
  {
    id: "train-noise-overfit", title: ["噪声点与泛化落差", "Noise fitting and the generalization gap"],
    goal: ["找出训练继续变好的时段。", "Find an interval where training improves and held-out loss does not."],
    topic: "learning-curves-gap", advanced: true,
    settings: { dataset: "circle", networkShape: "8,8,8", noise: 45, percTrainData: 10, learningRate: 0.1 },
    steps: [
      ["打开测试点。记录两条线。", "Show held-out points and record both curves."],
      ["继续训练，找孤立预测岛。", "Train longer and look for small prediction islands."],
      ["降低噪声，再跑相同轮数。", "Lower noise and repeat at equal epochs."],
      ["对照孤立点与测试损失。", "Relate isolated decisions to held-out loss."],
    ],
  },
  {
    id: "train-mini-batch-updates", title: ["批大小与每轮更新次数", "Batch size and updates per epoch"],
    goal: ["区分样本遍历与权重更新。", "Separate dataset passes from weight updates."],
    topic: "learning-curves-gap",
    settings: { dataset: "gauss", networkShape: "3,2", percTrainData: 60, batchSize: 1, noise: 25, learningRate: 0.03 },
    steps: [
      ["保持三百个训练样本。", "Keep the 300 training samples fixed."],
      ["用批大小 1，走一轮。", "Take one epoch with batch size 1."],
      ["改为 30，重置再走。", "Reset and take one epoch with batch size 30."],
      ["三百次更新变成十次。", "Compare 300 updates versus 10 in one pass."],
    ],
  },
  {
    id: "train-radial-features", title: ["平方特征展开圆环", "Radial separation with squared features"],
    goal: ["用平方和解释圆形边界。", "Explain a circular boundary through squared coordinates."],
    topic: "nonlinear-activation",
    settings: { dataset: "circle", networkShape: "", activation: "linear", noise: 10 },
    steps: [
      ["只用原坐标训练一次。", "Train on the original coordinates."],
      ["打开两个平方特征。", "Enable both squared features."],
      ["看线性分界折回原平面。", "Compare the linear split in feature space with its round shape in the original plane."],
    ],
  },
  {
    id: "train-sigmoid-saturation", title: ["Sigmoid 饱和与学习停滞", "Sigmoid saturation and stalled training"],
    goal: ["找出近乎同色的隐藏图。", "Find a nearly uniform, saturated hidden map."],
    topic: "nonlinear-activation", advanced: true,
    settings: { dataset: "gauss", activation: "sigmoid", networkShape: "3,3,3,3", noise: 20, learningRate: 0.03 },
    steps: [
      ["悬停首层，查看偏置。", "Hover the first hidden layer and inspect a bias."],
      ["将它手调为 12，再训练。", "Edit it to 12 and advance training."],
      ["近乎恒定的输出梯度小。", "A nearly constant saturated output has a small derivative."],
    ],
  },
  {
    id: "train-rate-width-interaction", title: ["学习率与网络宽度交互", "Interaction of learning rate and width"],
    goal: ["用四次训练对照两种因素。", "Use a 2-by-2 experiment to compare the two factors."],
    topic: "learning-curves-gap", advanced: true,
    settings: { dataset: "gauss", activation: "relu", networkShape: "2", noise: 30, learningRate: 0.003, batchSize: 10 },
    steps: [
      ["宽度取 2 和 8。", "Use widths 2 and 8."],
      ["学习率取 0.003 和 3。", "Try rates 0.003 and 3 with each width."],
      ["每次走相同轮数，记损失。", "Use equal epochs and record both losses for each run."],
      ["检查宽度是否改变结论。", "Check whether the rate comparison changes with width."],
    ],
  },
  {
    id: "train-roc-ranking", title: ["扫阈值看 ROC 和排序", "ROC curves and score ranking"],
    goal: ["核对误报率与真正率。", "Check the false-positive and true-positive rates."],
    topic: "precision-recall", advanced: true, evaluation: "roc",
    settings: { dataset: "gauss", networkShape: "4,2", noise: 40, percTrainData: 60 },
    steps: [
      ["先读初始曲线面积。", "Read the area before training."],
      ["训练十轮，再拖动阈值。", "Train ten epochs and move the threshold."],
      ["阈值移动点，排序决定线。", "Threshold changes move the marker; ranking determines the curve."],
    ],
  },
  {
    id: "train-pr-prevalence", title: ["正例变少时的 PR 曲线", "Precision–recall under class imbalance"],
    goal: ["保留排序，改变正例比例。", "Keep the model's ranking and change held-out prevalence."],
    topic: "precision-recall", advanced: true, evaluation: "pr",
    settings: { dataset: "xor", networkShape: "6,4", noise: 15, percTrainData: 60 },
    steps: [
      ["训练十轮，固定一个对照。", "Train ten epochs and pin a baseline."],
      ["减少测试集中保留的正例。", "Keep a smaller, uniformly sampled fraction of positive test cases."],
      ["看基准线和精确率同变。", "Compare the prevalence baseline and precision."],
      ["负例更多会稀释判正结果。", "More negatives per positive can dilute positive predictions."],
    ],
  },
];

function playgroundPath(settings: Setup, evaluation?: string) {
  const query = evaluation ? "?evaluation=" + evaluation : "";
  const hash = new URLSearchParams(Object.entries({
    problem: "classification", seed: "0.31415", showTestData: true, ...settings,
  }).map(([key, value]) => [key, String(value)]));
  return `training-lab/index.html${query}#${hash.toString()}`;
}

export const learningEngineMigrations = {
  "gradient-descent": {
    path: playgroundPath({ dataset: "gauss", networkShape: "", activation: "linear", noise: 15, learningRate: 0.01 }),
    title: "TensorFlow Playground",
    steps: ["单步观察损失。", "记录五轮后的损失。", "调大学习率，再跑五轮。", "步子太大可能越过低点。"],
  },
  "classification-threshold": playgroundPath({
    dataset: "gauss", networkShape: "4,2", seed: "0.271828", noise: 30, percTrainData: 50,
  }, "threshold"),
};

export const trainingDeepCases: NativeCase[] = cases.map(({ id, title, goal, steps, topic, settings, advanced, evaluation }) => ({
  id, space: "learning", title: title[0], english: title[1], description: goal[0], englishDescription: goal[1],
  runtime: evaluation ? "TensorFlow Playground · D3" : "TensorFlow Playground",
  path: playgroundPath(settings, evaluation), topicIds: [topic], level: advanced ? "高级" : "进阶",
  steps: steps.map(step => step[0]), stepsEn: steps.map(step => step[1]), reference: "/professional/training-lab/SOURCE.txt",
}));
