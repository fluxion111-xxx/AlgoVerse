import type { NativeCase } from "./nativeCaseLibrary";

const lessons = [
  ["signed-bit-limit","补码范围边界的乘二","Overflow when doubling in two's complement","输入极值和区间中部。","Double signed three-bit words and inspect overflow separately.","前两位异号表示溢出。","Doubling overflows exactly when the two leading bits differ."],
  ["carry-skip","进位跳跃的分组传播","Grouped carry skip through propagation","让组内全传播。再打断一位。","Create a fully propagating group, then break propagation at one position.","全传播时入口直达出口。","An all-propagating group passes its carry input directly."],
  ["address-window","地址窗口译码与镜像冲突","Partially decoded address aliases","分别拨动页位与页内位。","Toggle a page bit and an offset bit to find address aliases.","缺失高位译码会造成镜像。","Ignoring an upper bit aliases two address windows."],
  ["safety-lock","写保护需要两级授权","Two-condition write authorization","只给写使能，未给权限。","Compare write enable with and without authorization and lock.","锁位可压制两级授权。","A protective lock overrides either authorized path."],
  ["hysteresis","双阈值产生的温控记忆","Two-threshold thermostat memory","让信号留在阈值间。观察历史。","Keep the reading between thresholds and compare histories.","中间区域继承上一拍。","The region between thresholds retains the previous state."],
  ["ones-counter","串行连续一的计数清零","Counting a consecutive run of ones","用零截断连续一。核对清零。","Insert a zero and inspect whether the consecutive count clears.","间断会让游标回到零。","A break resets the run count."],
  ["role-rotation","三态循环遇到非法编码","Recovery from an illegal state code","强制非法编码。观察复位一步。","Inject the illegal code and observe one-step recovery.","未用状态转回合法起点。","An unused coding state returns to the legal start."],
  ["edge-rise","只对上升沿输出脉冲","Rising-edge pulse detector","持续按住输入，再松开重按。","Hold the input and compare the initial rise with the steady level.","相邻样本共同决定边沿。","A rising edge needs two successive samples."],
  ["watchdog","心跳超时的两拍门槛","Heartbeat watchdog threshold","停发两拍。再插入一次心跳。","Stop two beats and then insert a heartbeat before the threshold.","任一有效心跳清除历史。","A heartbeat clears the missed-sample history."],
  ["toggle-enable","时钟使能保留分频相位","Clock enable preserves divider phase","中途停使能，再恢复计数。","Disable a running divider, then check resumed phase.","禁止时寄存器保留相位。","Disabling the update preserves stored phase."],
  ["gray","格雷编码的单位置变化","Gray encoding across a binary carry","拨过二进制进位边界。","Inspect two carry boundaries and compare changed bit positions.","相邻编号只改一位格雷码。","Successive binary numbers map to single-bit Gray transitions."],
  ["majority","三副本表决与故障指示","Triple modular redundancy and disagreement","翻转一个副本，再翻转两个。","Inject one fault and then two; compare vote and disagreement.","双故障可改写多数。","Two faults can reverse the voted value."],
  ["round-directed","浮点定向舍入的符号","Sign-dependent directed rounding","保持非精确尾部，翻转符号。","Keep the discarded tail inexact and flip the sign.","向上取整只提高正数幅值。","Rounding toward positive infinity increments only positive inexact magnitudes."],
  ["bcd-adjust","半字节十进制修正门槛","BCD correction beyond nine","对照 9、10 和外部进位。","Compare nine, ten and an external decimal carry.","无效半字节需加六。","An invalid nibble requires a six-unit correction."],
  ["ones","指示位是否独占编号","Detecting valid one-hot encodings","比较缺席、独占和双选。","Compare empty, exclusive and conflicting grant vectors.","同一拍只能独占一条线。","Exactly one grant is permitted per beat."],
  ["ring-arbiter","前次授予影响下一次仲裁","Alternating priority under contention","让两端持续请求，再释放一路。","Keep both clients ready, then release one and inspect the chosen grant.","平局轮换上次的胜方。","Contended requests alternate following the remembered grant."],
  ["capture-gate","首个请求锁住故障原因","First-error register freezes its reason","触发故障后继续换原因位。","Change the reason bit after triggering an error.","后到故障不会覆盖首因。","Later faults cannot overwrite the captured reason."],
  ["break-before","总线换向的隔离空拍","Break-before-make switching","交换方向并追踪空档。","Reverse the direction and locate the dead cycle.","新旧方向一致后才驱动。","A path drives only when both direction samples agree."],
  ["conditional-capture","满邮箱时的覆盖策略","Overwrite control on a full mailbox","先填邮箱。比较允许覆盖前后。","Fill the mailbox and compare retaining versus overwriting a pending value.","满时是否接纳由策略位控制。","A policy input controls whether a full mailbox accepts another value."],
  ["sequence-101","重叠序列的匹配状态","Overlapping 101 sequence matches","输入 10101。数两次命中。","Feed 10101 and locate both overlapping matches.","匹配末位可作下一次开头。","The last one can begin the next match."],
] as const;

export const capstoneCircuits: NativeCase[] = lessons.map(([key,title,english,description,englishDescription,why,whyEn]) => ({
  id: "digital-cap-" + key, space: "circuits", level: "高级", title, english, description, englishDescription,
  runtime: "CircuitVerse · 教学仿真", path: "circuits/index.html?activity=digital-cap-" + key, topicIds: [["gray","majority","round-directed","bcd-adjust","ones"].includes(key) ? "multiplexer-select-line" : "clocked-register"],
  steps: [description, "先猜灯态，再拨输入。若有 CLK，再打一拍。", why],
  stepsEn: [englishDescription, "Predict the output, toggle inputs and pulse CLK when present.", whyEn],
}));
