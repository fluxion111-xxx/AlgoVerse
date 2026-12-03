import type {NativeCase} from "./nativeCaseLibrary";
export const secondRoundCircuits: NativeCase[] = ([
  ["digital-r2-hamming","海明码的错误定位","Hamming syndrome location","高级","从全零码字翻转第三位。再翻第七位。综合征按位给出单错位置。","Flip bit three, then bit seven, in the zero codeword. Read the binary syndrome for a single error."],
  ["digital-r2-bcd","十进制加法的校正判据","Decimal adjustment detector","进阶","对比二进制和 9、10 与 16。定位加六校正的两个来源。","Compare sums 9, 10 and 16. Locate the carry and invalid-digit paths."],
  ["digital-r2-mul","两位乘法的部分积阵列","Partial-product multiplier","高级","从二乘三改到三乘三。沿交叉部分积找到最高位进位。","Compare 2×3 and 3×3. Trace the carry from overlapping partial products."],
  ["digital-r2-signed-less","补码比较的符号偏置","Sign-biased comparison","高级","交换 10 和 01。观察符号不同与同号时哪一级生效。","Compare 10 and 01 in both orders; isolate sign-bit priority from the tie-break."],
  ["digital-r2-arbiter","轮转仲裁的授权逻辑","Round-robin grant stage","高级","两路同时申请时切换轮次。撤下一路后核对空闲授权。轮次由输入提供。","Toggle the supplied turn on a tie, then drop one request. Check mutual exclusion."],
  ["digital-r2-ready","弹性缓冲的握手条件","Elastic buffer handshakes","高级","满缓冲区先阻塞再放行。观察同拍进出。手动回填下一状态。","Stall a full buffer, then drain and refill in one cycle. Feed NextFull back manually."],
  ["digital-r2-lfsr","线性反馈移位的状态轨道","LFSR next-state orbit","高级","从 001 逐次回填三位输出。比较非零周期与全零锁定。","Feed successive outputs back starting at 001. Compare the nonzero cycle with the all-zero lock."],
  ["digital-r2-booth","布斯重编码的加减控制","Booth recoder controls","高级","依次送入 01110 的相邻位。用起止跳变解释连续一串 1。","Slide across adjacent bits of 01110. Identify add/subtract transitions around a run of ones."],
  ["digital-r2-onehot","独热状态的合法性检测","One-hot invariant checker","进阶","逐次从空状态拨到一位、两位。找出非法状态的两种原因。","Set zero, one and two active states. Distinguish missing and multiple selections."],
  ["digital-r2-johnson","扭环计数的合法状态","Johnson counter orbits","高级","从 000 和 010 分别回填输出。记录两个互不相交的环。","Feed back the computed state from 000 and 010. Record the two disjoint orbits."],
  ["digital-r2-edge","历史采样与边沿脉冲","Sampled edge detector","进阶","手动送入相邻两拍。区分持续高电平与上升沿，观察使能。","Supply successive samples; distinguish a held level, a rising edge and a disabled event."],
  ["digital-r2-bypass","寄存器前递与零号寄存器","Forwarding with a zero register","高级","让读写地址相同。改写零号或关闭写使能，检查旁路失效条件。","Match read and write addresses, then test register zero and disabled writes."],
  ["digital-r2-align","半字对齐与字节写使能","Halfword alignment and byte lanes","进阶","比较双通道写入与单通道写入。奇地址发起整字操作会亮故障灯。","Compare a two-lane word with a single-lane byte write. Flag an odd word address."],
  ["digital-r2-seq101","重叠序列的状态转移","Overlapping 101 recognizer","高级","依次送入 10101。逐拍回填状态，解释两次命中共享哪一位。","Feed 10101 and copy each next state back. Identify the bit shared by both matches."],
  ["digital-r2-crc","串行 CRC 的一步余数","Serial CRC remainder step","高级","按最高位优先送入 1011。回填余数，再补三个零观察移位。","Clock 1011 manually, MSB first, using polynomial x³+x+1. Append zeros and track the remainder."],
] as const).map(([id,title,english,level,description,englishDescription])=>({
  id,title,english,level,description,englishDescription,space:"circuits",runtime:"CircuitVerse",topicIds:["de-morgan-gates"],
  path:"circuits/index.html?activity="+id,steps:[description,"沿亮起的连线核对输出。"],stepsEn:[englishDescription,"Trace the active paths to the output pins."],reference:"/professional/circuits/course/"+id+".json",
}));
