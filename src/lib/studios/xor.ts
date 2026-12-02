import {
  Activations,
  Errors,
  buildNetwork,
  forwardProp,
  backProp,
  updateWeights,
} from "./vendor/playground/nn";
import type { RuntimeTrial } from "../runtimeTrial";

const training = [-1, -0.6, -0.2, 0.2, 0.6, 1];
const heldOut = [-0.8, -0.4, 0.4, 0.8];
const outcome = (x: number, y: number) => (x * y < 0 ? 1 : -1);
const samples = (axis: number[]) =>
  axis.flatMap((x) => axis.map((y) => ({ x, y, target: outcome(x, y) })));

export type XorInput = { activation: "linear" | "tanh"; width: number; epochs: number; rate: number };

export function parseXorInput(source: string): XorInput {
  if (typeof source !== "string" || source.length > 2048) throw Error("网络配置最多 2048 字。");
  const input: XorInput = JSON.parse(source);
  if (!input || Object.keys(input).sort().join() !== "activation,epochs,rate,width") {
    throw Error("请填写激活函数、宽度、轮数和学习率。");
  }
  const { activation, width, epochs, rate } = input;
  if (
    !["linear", "tanh"].includes(activation) ||
    !Number.isInteger(width) ||
    width < 2 ||
    width > 8 ||
    !Number.isInteger(epochs) ||
    epochs < 1 ||
    epochs > 240 ||
    !Number.isFinite(rate) ||
    rate < 0.005 ||
    rate > 0.25
  )
    throw Error("请检查网络参数范围。");
  return { activation, width, epochs, rate };
}

export function trainXor(source: string) {
  const { activation, width, epochs, rate } = parseXorInput(source);
  const network = buildNetwork(
    [2, width, 1],
    activation === "tanh" ? Activations.TANH : Activations.LINEAR,
    Activations.TANH,
    null!,
    ["x", "y"],
    true,
  );
  // Deterministic nonzero weights break symmetry. Each run uses the same initialization.
  for (const [layerIndex, layer] of network.entries()) {
    for (const [nodeIndex, node] of layer.entries()) {
      for (const [index, link] of node.inputLinks.entries()) {
        link.weight =
          0.45 * Math.sin((layerIndex + 1) * (nodeIndex + 2) * (index + 3));
      }
      if (layerIndex) node.bias = 0.12 * Math.cos(nodeIndex + 1);
    }
  }
  const train = samples(training),
    test = samples(heldOut);
  function measure(set: typeof train) {
    let loss = 0,
      correct = 0;
    for (const { x, y, target } of set) {
      const predicted = forwardProp(network, [x, y]);
      loss += Errors.SQUARE.error(predicted, target);
      if ((predicted >= 0 ? 1 : -1) === target) correct++;
    }
    return { loss: loss / set.length, correct };
  }
  const steps: string[][] = [];
  for (let epoch = 0; epoch <= epochs; epoch++) {
    if (epoch > 0) {
      for (const { x, y, target } of train) {
        forwardProp(network, [x, y]);
        backProp(network, target, Errors.SQUARE);
        updateWeights(network, rate, 0);
      }
    }
    if (epoch === epochs || epoch % 5 === 0)
      steps.push([
        String(epoch),
        measure(train).loss.toFixed(5),
        measure(test).loss.toFixed(5),
      ]);
  }
  const score = measure(test);
  const trial: RuntimeTrial = {
    parameters: {
      source: JSON.stringify({ activation, width, epochs, rate }),
      activation,
      width,
      epochs,
      rate,
    },
    metrics: {
      "Training loss": Number(steps.at(-1)![1]),
      "Held-out loss": Number(score.loss.toFixed(5)),
      "Held-out correct": score.correct,
      "Held-out size": test.length,
    },
    columns: ["Epoch", "Training loss", "Held-out loss"],
    steps,
    runtimeVersion: "TensorFlow Playground · 02469bd",
  };
  const gridSize = 31;
  const grid = Array.from({ length: gridSize ** 2 }, (_, index) => {
    const x = ((index % gridSize) / (gridSize - 1)) * 2 - 1;
    const y = 1 - (Math.floor(index / gridSize) / (gridSize - 1)) * 2;
    return forwardProp(network, [x, y]);
  });
  return { trial, grid, gridSize, test };
}
