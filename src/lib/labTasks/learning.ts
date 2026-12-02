import type { StudioTask } from "./types";

export const learningTasks: StudioTask[] = [
  {
    id: "train-fit-residual", title: "拟合一条直线", description: "用样本训练，再预测。",
    space: "learning", runtime: "ml.js", topicIds: ["linear-regression-residual-mse", "least-squares-normal-equation"],
    goal: "从直线上读出预测值。",
    steps: ["检查样本坐标。", "拟合斜率与截距。", "修改一个纵坐标。"],
    starter: '{"samples":[[0,1],[1,3],[2,5],[3,7],[4,9],[5,11]],"trainCount":4,"predictAt":6}',
    challenge: "让直线经过原点。",
  },
  {
    id: "train-holdout", title: "留出一组样本", description: "比较训练和留出误差。",
    space: "learning", runtime: "ml.js", topicIds: ["train-test-split", "linear-regression-residual-mse"],
    goal: "用固定留出集检查泛化。",
    steps: ["按顺序切分样本。", "比较两条误差线。", "调节训练样本数。"],
    starter: '{"samples":[[0,1],[1,2],[2,5],[3,6],[4,9],[5,12],[6,16],[7,19]],"trainCount":5,"predictAt":8}',
    challenge: "拨动分界，比较误差。",
  },
  {
    id: "train-influential-point", title: "移动一个观测点", description: "高杠杆样本怎样拉动直线？",
    space: "learning", runtime: "ml.js", topicIds: ["least-squares-normal-equation", "linear-regression-residual-mse"],
    goal: "观察远端样本影响。",
    steps: ["拟合原始样本。", "调低远端点的 y。", "比较两轮斜率。"],
    starter: '{"samples":[[0,0],[1,2],[2,4],[3,6],[9,34],[4,8],[5,10]],"trainCount":5,"predictAt":7}',
    challenge: "让留出误差回到零。",
  },
];
