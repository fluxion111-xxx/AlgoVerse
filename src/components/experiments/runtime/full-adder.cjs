const { HeadlessCircuit } = require("digitaljs");
const { Vector3vl } = require("3vl");

const devices = {
  a: { type: "Input" }, b: { type: "Input" }, cin: { type: "Input" },
  first: { type: "Xor" }, both: { type: "And" }, propagated: { type: "And" },
  sumGate: { type: "Xor" }, carryGate: { type: "Or" },
  sum: { type: "Output" }, carry: { type: "Output" },
};
const wire = (from, to, port) => ({ from: { id: from, port: "out" }, to: { id: to, port } });
const connectors = [
  wire("a", "first", "in1"), wire("b", "first", "in2"),
  wire("a", "both", "in1"), wire("b", "both", "in2"),
  wire("first", "sumGate", "in1"), wire("cin", "sumGate", "in2"),
  wire("first", "propagated", "in1"), wire("cin", "propagated", "in2"),
  wire("both", "carryGate", "in1"), wire("propagated", "carryGate", "in2"),
  wire("sumGate", "sum", "in"), wire("carryGate", "carry", "in"),
];

function runFullAdder(bits) {
  if (!/^[01]{3}$/.test(bits) || typeof bits !== "string") throw new TypeError("无效输入");
  const circuit = new HeadlessCircuit({ devices, connectors, subcircuits: {} });
  const steps = [];
  try {
    ["a", "b", "cin"].forEach((id, i) => circuit.setInput(id, Vector3vl.fromBool(bits[i] === "1")));
    while (circuit.hasPendingEvents && steps.length < 20) {
      circuit.updateGatesNext();
      steps.push([String(circuit.tick), circuit.getOutput("sum").toBin(), circuit.getOutput("carry").toBin()]);
    }
    if (circuit.hasPendingEvents || circuit.hasWarnings()) throw new Error("电路未稳定");
    return { parameters: { A: +bits[0], B: +bits[1], Cin: +bits[2] },
      metrics: { "和位": circuit.getOutput("sum").toNumber(), "进位": circuit.getOutput("carry").toNumber(), "稳定时刻": circuit.tick },
      columns: ["仿真时刻", "和位", "进位"], steps, runtimeVersion: "DigitalJS 0.14.2" };
  } finally {
    circuit.shutdown();
  }
}

module.exports = { runFullAdder };
