import type {NativeCase} from "./nativeCaseLibrary";
export const finalParser: NativeCase[] = ([
  ["phi","汇合点的三路赋值","Three reaching definitions","取大单且会员。追踪费用赋值。把第二次判断改成互斥分支。","Trace writes for a large VIP order. Make the second test exclusive.","两个条件能先后改写同一值。改成互斥后只走一支。","Both writes can reach the same path before the rewrite.","flow"],
  ["store","所有出口前的无效写入","A store overwritten on every path","追踪 99 能否走到返回。给第二次写入加条件。","Trace whether 99 can reach return. Guard the fallback store.","新增路径保留了初值。","The extra path can deliver the initial value.","flow"],
  ["licm","循环不变量的外提","Hoisting a loop invariant","找出回边上的平方。将平方移到循环之前。","Move the square before the loop and trace the back edge.","回边不再重访平方。","The back edge no longer revisits the multiplication.","flow"],
  ["peel","首轮剥离与空输入","Loop peeling and empty inputs","将首项移出循环。为空表加出口。比较边界路径。","Peel the first element and guard the empty case. Trace both entry paths.","空表路径跳过首次读取。","The empty path bypasses the peeled read.","flow"],
  ["tail","尾递归改写为累加循环","Eliminating a tail call","用循环代替尾调用。保留累加值。查找消失的自调用。","Carry the accumulator in a loop and locate the removed self-call.","取整调用保留，自调用消失。","Floor remains in the call graph while the self-call disappears.","calls"],
  ["mutual","奇偶解析器的互递归","Mutual recursion in a recognizer","沿调用找到闭环。改动回边。核对哪个函数还能递归。","Find the cycle and redirect its return edge to accept.","两个函数间的回路消失。","Redirecting the return edge breaks the pair's cycle.","calls"],
  ["callback","注册回调与实际调用点","Registration versus invocation","去掉箭头函数外壳。查看读取与记录归入哪个作用域。","Remove the arrow wrapper and locate the new owner of read and log.","移除包装后，注册时就求值。","The registered argument is evaluated immediately after unwrapping.","calls"],
  ["iife","立即调用与延迟构造","Immediate versus deferred construction","让 install 返回函数本身。区分构造体内外的调用。","Return the builder itself and compare its enclosing calls.","allocate 仍在内部。外层少一次调用。","Allocation stays in the inner scope; the outer invocation disappears.","calls"],
  ["delegate","显式委派与内联调用","Inlining a forwarding wrapper","将转发点内联。检查调用者如何绕过中间函数。","Inline the forwarding call inside accept and inspect its new target.","转发函数仍在树上，但入口绕开它。","The wrapper remains declared while the entry bypasses it.","calls"],
  ["computed","表驱动分派的静态边界","Static limits of table dispatch","用查表替代两处调用。解释图中哪些目标无法静态确定。","Replace the two targets with indexed dispatch. Inspect the unresolved target.","图中只见下标调用。具体目标取决于输入。","The syntactic call site cannot resolve the runtime table entry.","calls"],
  ["guard","支配读取的空值守卫","Dominance of a guard over a read","将读取移到守卫前。追踪空值进入哪条语句。","Move the read before the guard and trace the null input.","空值先到读取点。图只展示显式边。","The read now precedes the check; implicit exceptions are outside this graph.","flow"],
  ["sentinel","哨兵扫描与越界检查","Sentinel search and bounds checks","加上末尾哨兵。比较两种循环的退出条件与清理路径。","Append a sentinel, remove the bounds check and restore the array after the loop.","原循环有两种出口。哨兵版合并为一次判断。","The sentinel gives the loop a single exit test.","flow"],
  ["unswitch","稳定条件的循环外分支","Loop unswitching","把固定模式移到循环外。数判断位置和循环体副本。","Move the invariant mode outside the loop. Count tests and body copies.","重复测试减少，循环副本增加。","A single mode test selects between two loop bodies.","flow"],
  ["fusion","独立循环的遍历融合","Fusion of two independent reductions","将两次归约放进同一轮。数回边并检查数组依赖。","Fuse the reductions and count back edges. Check that neither writes the array.","两个独立归约共享一次遍历。","Both reductions consume the same unmodified element.","flow"],
  ["lazy","惰性回退与急切调用","Lazy fallback versus eager arguments","将短路改为辅助调用。定位回退表达式的新父节点。","Wrap both operands in a helper call. Locate the fallback's new parent.","普通实参在调用之前求值。","Ordinary arguments are evaluated before entering the helper.","ast"],
  ["alias","对象别名与浅复制","Object alias versus shallow copy","加入浅复制。沿成员链找到仍共享的嵌套对象。","Introduce a shallow copy and trace the nested member still shared.","外层对象独立。嵌套 cache 仍被共享。","Only the outer object is copied; the nested cache is still shared.","ast"]
] as const).map(([key,title,english,description,englishDescription,why,whyEn,mode])=>({
  id:"parser-final-"+key,space:"compiler",title,english,description,englishDescription,
  level:mode==="ast"?"进阶":"高级",runtime:"Monaco · Esprima · ESTree",topicIds:["context-free-grammar"],
  path:"parser-lab/demo/index.html?lesson=final-"+key,reference:"/professional/parser-lab/SOURCE.txt",
  steps:[description,why],stepsEn:[englishDescription,whyEn]
}));
