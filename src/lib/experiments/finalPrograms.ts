import type {Foundation} from "./programFoundations";

export const finalPrograms: Foundation[] = [
  {
    id: "final-except-groups", title: ["异常组的部分处理","Splitting an exception group"], language: "python", view: "calls", level: "高级",
    topic: "recursion-stack",
    task: ["切换捕获的异常类型。比较内外两层收到的数量。","Change the handled subtype and count the remainder."], observation: ["内层只取走匹配成员。","The remainder is propagated as a new group."],
    choices: [["分组捕获值异常","Catch value errors"],["改捕获键异常","Catch key errors"]],
    source: alternate => `done = []
try:
    try:
        raise ExceptionGroup("batch", [ValueError(1), KeyError(2), ValueError(3)])
    except* ${alternate ? "KeyError" : "ValueError"} as group:
        done.append(len(group.exceptions))
except ExceptionGroup as rest:
    done.append(len(rest.exceptions))
print(done)`,
  },
  {
    id: "final-exit-transfer", title: ["退出栈的清理权转移","Transferring ownership of cleanup"], language: "python", view: "calls", level: "高级",
    topic: "recursion-stack",
    task: ["转移回调后退出作用域。定位释放与检查点的先后。","Transfer the cleanup callbacks and inspect their order around a checkpoint."], observation: ["回调跟随持有它的退出栈。","Transferred callbacks wait for the destination stack to close."],
    choices: [["当前栈清理","Release on exit"],["转交清理权","Transfer cleanup"]],
    source: alternate => `from contextlib import ExitStack
events = []
owner = ExitStack()
with ExitStack() as stack:
    stack.callback(events.append, "disk")
    stack.callback(events.append, "stream")
    ${alternate ? "owner = stack.pop_all()" : "pass"}
events.append("checkpoint")
owner.close()
print(" ".join(events))`,
  },
  {
    id: "final-row-view", title: ["缓冲区切片的写回边界","Writable buffer views versus detached bytes"], language: "python", view: "cells", level: "进阶",
    topic: "array-indexing",
    task: ["截取缓冲区的中段。逐格跟踪修改可见的范围。","Slice the middle of a buffer and trace which owner sees a write."], observation: ["视图保留原缓冲区的存储。","A view addresses the original bytes at an offset."],
    choices: [["共享视图","Shared view"],["独立切片","Detached slice"]],
    source: alternate => `data = bytearray([4, 8, 12, 16])
part = ${alternate ? "data[1:3]" : "memoryview(data)[1:3]"}
part[0] = 7
print(list(data), list(part))`,
  },
  {
    id: "final-group-cursor", title: ["分组迭代器的游标寿命","Lifetime of a streaming group"], language: "python", view: "references", level: "高级",
    topic: "python-aliasing",
    task: ["移动外层游标前后读取首组。查看哪一组被消费。","Advance the outer iterator and inspect the previous group."], observation: ["流式分组共享底层游标。","A retained list survives advancement; a live group shares the input cursor."],
    choices: [["保留游标","Retain cursor"],["保存整组","Materialize group"]],
    source: alternate => `from itertools import groupby
groups = groupby("AAABB")
key, part = next(groups)
first = ${alternate ? "list(part)" : "part"}
other, tail = next(groups)
print(len(list(first)), len(list(tail)))`,
  },
  {
    id: "final-tarjan-bridge", title: ["回边怎样保护桥边","A back edge removes a bridge"], language: "python", view: "calls", level: "高级",
    topic: "recursion-stack",
    task: ["给树边补一条回边。对照发现序和子树最低序。","Add one back edge and compare discovery and low-link values."], observation: ["低序越过父节点就有绕行路。","A tree edge is a bridge only if its child's low value exceeds the parent's discovery number."],
    choices: [["树形连接","Tree edges"],["补一条回边","Insert back edge"]],
    source: alternate => `edges = [(0,1),(1,2),(2,3)] + ${alternate ? "[(0,2)]" : "[]"}
adj = [[] for _ in range(4)]
for a,b in edges:
    adj[a].append(b)
    adj[b].append(a)
seen = {}; low = {}; bridges = []
def visit(v,p):
    seen[v] = low[v] = len(seen)
    for w in adj[v]:
        if w == p: continue
        if w not in seen:
            visit(w,v)
            low[v] = min(low[v],low[w])
            if low[w] > seen[v]: bridges.append((v,w))
        else: low[v] = min(low[v],seen[w])
visit(0,-1)
print(len(bridges),low[2])`,
  },
  {
    id: "final-persistent-path", title: ["路径复制保住旧版本","Path copying across persistent versions"], language: "python", view: "references", level: "高级",
    topic: "python-aliasing",
    task: ["更新树的一侧。核对旧值和未改子树的身份。","Update one branch and compare values and untouched subtree identity."], observation: ["只复制从根到修改点的路径。","A path copy preserves old nodes and shares the untouched subtree."],
    choices: [["就地更新","Mutate in place"],["复制修改路径","Copy the path"]],
    source: alternate => `old = [[2,5],[7,9]]
new = ${alternate ? "[old[0][:], old[1]]" : "old"}
new[0][1] = 8
print(old[0][1], new[0][1], old[1] is new[1])`,
  },
  {
    id: "final-pattern-guard", title: ["结构匹配的守卫回退","Guard failure after destructuring"], language: "python", view: "flow", level: "高级",
    topic: "branch-coverage",
    task: ["让同一条记录穿过两条模式。跟踪守卫失败后的分支。","Trace a matching record through a failing guard and its fallback."], observation: ["结构匹配成功后才检查守卫。","A failed guard continues at the next case with the same subject."],
    choices: [["配额不足","Low limit"],["提高配额","Raise limit"]],
    source: alternate => `record = {"op":"move","qty":5}
limit = ${alternate ? "6" : "4"}
match record:
    case {"op":"move","qty":n} if n <= limit:
        action = "apply"
    case {"op":"move","qty":n}:
        action = "defer"
print(action, n)`,
  },
  {
    id: "final-default-cache", title: ["默认容器的跨调用寿命","Default-object lifetime across calls"], language: "python", view: "references", level: "进阶",
    topic: "python-aliasing",
    task: ["连续调用两次。比较默认容器与逐次新建的容器。","Call the recorder twice and compare the identity and contents."], observation: ["默认对象在定义时就已创建。","A mutable default survives independent calls to the same function."],
    choices: [["沿用默认表","Shared default"],["每次新建","Fresh per call"]],
    source: alternate => `def record(x, bag=${alternate ? "None" : "[]"}):
    if bag is None: bag = []
    bag.append(x)
    return bag
a = record(4)
b = record(9)
print(a, b, a is b)`,
  },
  {
    id: "final-virtual-base", title: ["菱形对象的基类子对象数","Counting base subobjects in a diamond"], language: "cpp", view: "references", level: "高级",
    topic: "cpp-raii",
    task: ["从左右路径写读同一字段。比较两条地址是否相等。","Write through the left base and inspect identity through the right path."], observation: ["虚继承共享一份基类存储。","Virtual inheritance shares one base subobject across both paths."],
    choices: [["独立基类","Separate bases"],["共享虚基类","Shared virtual base"]],
    source: alternate => `#include <cstdio>
struct Base { int value=1; };
struct Left: ${alternate ? "virtual" : ""} public Base {};
struct Right: ${alternate ? "virtual" : ""} public Base {};
struct Child: Left, Right {};
int main(){
 Child c;
 Base *a=static_cast<Left*>(&c);
 Base *b=static_cast<Right*>(&c);
 a->value=9;
 std::printf("%d %d\\n",a==b,b->value);
}`,
  },
  {
    id: "final-exception-rethrow", title: ["重抛能否保留动态类型","Dynamic type across a rethrow"], language: "cpp", view: "calls", level: "高级",
    topic: "recursion-stack",
    task: ["从基类引用捕获。比较原样重抛与按值抛出。","Catch by base reference, then compare rethrowing with throwing a copy."], observation: ["原样重抛保留原异常对象。","A bare rethrow preserves the original exception's dynamic type."],
    choices: [["原样重抛","Bare rethrow"],["按值抛出","Throw a copy"]],
    source: alternate => `#include <cstdio>
struct Base {};
struct Detail: Base {};
int main(){
 const char* result="start";
 try{
  try {
   Detail original;
   throw original;
  } catch(const Base& e) {
   ${alternate ? "throw e;" : "throw;"}
  }
 }catch(const Detail&){result="detail";}
 catch(const Base&){result="base";}
 std::puts(result);
}`,
  },
  {
    id: "final-alias-owner", title: ["成员地址与智能指针控制块","Aliasing ownership of a member"], language: "cpp", view: "references", level: "高级",
    topic: "cpp-raii",
    task: ["释放主对象的句柄。查看成员句柄能否延长整体寿命。","Drop the root owner and track the aliased member's lifetime."], observation: ["别名指针可共享同一控制块。","The stored address can differ while ownership of the enclosing object is shared."],
    choices: [["别名持有","Alias member"],["独立持有","Separate owner"]],
    source: alternate => `#include <memory>
#include <cstdio>
struct Box{int x=7;~Box(){std::puts("drop");}};
int main(){
 std::shared_ptr<Box> p(new Box);
 ${alternate ? "std::shared_ptr<int> m(new int(p->x));" : "std::shared_ptr<int> m(p,&p->x);"}
 p.reset();
 std::printf("%d\\n",*m);
}`,
  },
  {
    id: "final-overload-bind", title: ["静态重载与动态派发接力","Static overload selection before dispatch"], language: "cpp", view: "calls", level: "高级",
    topic: "recursion-stack",
    task: ["用两个静态类型访问同一对象。逐步定位选中的签名。","Invoke the same object through base and derived static types."], observation: ["先选可见重载，再做虚派发。","Static type determines the overload set before virtual dispatch."],
    choices: [["经基类引用","Base reference"],["经派生引用","Derived reference"]],
    source: alternate => `#include <cstdio>
struct Base{virtual int f(int){return 1;}};
struct Derived: Base{int f(int) override{return 2;} int f(double){return 3;}};
int main(){
 Derived d;
 ${alternate ? "Derived& ref=d;" : "Base& ref=d;"}
 std::printf("%d\\n",ref.f(1.5));
}`,
  },
  {
    id: "final-arena-padding", title: ["线性内存池的对齐预算","Alignment budget in a bump arena"], language: "c", view: "cells", level: "高级",
    topic: "array-indexing",
    task: ["在三个字节之后申请整数块。跟踪填充和剩余容量。","Allocate after an odd-sized prefix and inspect padding and admission."], observation: ["填充也会占用可用空间。","Aligning the next offset consumes capacity before the request is admitted."],
    choices: [["七字节池","Seven-byte pool"],["八字节池","Eight-byte pool"]],
    source: alternate => `#include <stdio.h>
int main(void){
 int cursor=3,align=4,size=4,cap=${alternate ? "8" : "7"};
 int start=(cursor+align-1)/align*align;
 if(start+size<=cap)cursor=start+size;
 printf("%d %d\\n",start,cursor);
}`,
  },
  {
    id: "final-stable-compact", title: ["原地筛选的读写双游标","Stable in-place compaction"], language: "c", view: "cells", level: "进阶",
    topic: "array-indexing",
    task: ["切换保留谓词。跟踪写游标为何总在读游标后方。","Change the predicate and inspect the surviving prefix and write cursor."], observation: ["按读取顺序写回保留项。","The write cursor never overtakes the reader, preserving survivor order."],
    choices: [["保留偶数","Keep even"],["保留大值","Keep large"]],
    source: alternate => `#include <stdio.h>
int main(void){
 int a[]={5,2,4,1,6},w=0;
 for(int r=0;r<5;r++){
  if(${alternate ? "a[r]>=4" : "a[r]%2==0"}){a[w]=a[r];w++;}
 }
 for(int i=0;i<w;i++)printf("%d",a[i]);
 puts("");
}`,
  },
  {
    id: "final-unwind-jump", title: ["非局部跳转的返回路径","Two returns from one checkpoint"], language: "c", view: "flow", level: "高级",
    topic: "branch-coverage",
    task: ["选择直接返回或跨两层跳转。追踪恢复后的控制点。","Compare a normal return with a jump past two frames."], observation: ["恢复点的返回值区分两条路径。","The saved checkpoint returns a second time with the supplied nonzero value."],
    choices: [["逐层返回","Return normally"],["恢复检查点","Resume checkpoint"]],
    source: alternate => `#include <setjmp.h>
#include <stdio.h>
static jmp_buf env;
static void leaf(int jump){if(jump)longjmp(env,7);}
static void middle(int jump){leaf(jump);puts("middle");}
int main(void){
 int code=setjmp(env);
 if(code==0){middle(${alternate ? "1" : "0"});puts("normal");}
 else printf("resumed %d\\n",code);
}`,
  },
];
