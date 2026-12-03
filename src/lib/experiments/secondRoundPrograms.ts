import type { Foundation } from "./programFoundations";

export const secondRoundPrograms: Foundation[] = [
  {
    id: "r2-diamond-copy", title: ["带环对象的深拷贝","Copy a cyclic graph"],
    task: ["比较根环与共享子节点。浅拷贝仍指回旧根。","Compare root cycles and shared leaves after mutating a clone."],
    observation: ["深拷贝保留环与共享关系，但复制可变节点。","Deep copy recreates the cycle and shared leaf within the new graph."],
    view: "references", topic: "python-aliasing", language: "python", level: "高级",
    choices: [["浅拷贝","Shallow copy"],["深拷贝","Deep copy"]],
    source: alternate => `import copy
leaf = [3]
root = [leaf, leaf]
root.append(root)
clone = copy.${alternate ? "deepcopy" : "copy"}(root)
clone[0].append(8)
print(root[0], clone[2] is clone, clone[0] is clone[1])`,
  },
  {
    id: "r2-descriptor", title: ["描述符的读属性顺序","Descriptor lookup precedence"],
    task: ["在实例字典写入同名值。加上赋值钩子，追踪读属性去向。","Shadow an attribute on the instance and trace descriptor priority."],
    observation: ["有赋值钩子时描述符优先。","A data descriptor takes precedence over the instance dictionary."],
    view: "calls", topic: "recursion-stack", language: "python", level: "高级",
    choices: [["非数据描述符","Non-data field"],["数据描述符","Data field"]],
    source: alternate => `class Field:
    def __get__(self, obj, owner):
        return 12
    ${alternate ? "def __set__(self, obj, value): pass" : "pass"}
class Row:
    total = Field()
row = Row()
row.__dict__['total'] = 8
print(row.total)`,
  },
  {
    id: "r2-method-binding", title: ["绑定方法保留哪个对象","Bound method receiver"],
    task: ["先保存方法，再换接收者。对照两个对象的状态。","Keep a method before switching receivers and compare both counters."],
    observation: ["已绑定方法保留原接收者。","A bound method retains its original receiver."],
    view: "references", topic: "python-aliasing", language: "python", level: "进阶",
    choices: [["旧对象的方法","Saved method"],["重新绑定方法","Rebind method"]],
    source: alternate => `class Counter:
    def __init__(self, n):
        self.n = n
    def step(self):
        self.n += 1
a = Counter(2)
b = Counter(8)
step = a.step
ref = b
${alternate ? "step = ref.step" : "pass"}
step()
print(a.n, b.n)`,
  },
  {
    id: "r2-generator-close", title: ["关闭生成器如何触发清理","Closing a suspended generator"],
    task: ["停在首个 yield。比较 close 与继续取值的清理顺序。","Advance or close the suspended iterator and locate the cleanup event."],
    observation: ["close 会在暂停点触发清理。","Closing resumes cleanup at the suspension point."],
    view: "calls", topic: "recursion-stack", language: "python", level: "高级",
    choices: [["关闭","Close"],["恢复","Resume"]],
    source: alternate => `def stream():
    try:
        yield 3
        print('resume')
        yield 9
    finally:
        print('cleanup')
s = stream()
print(next(s))
${alternate ? "print(next(s))" : "s.close()"}
print('checkpoint')
s.close()`,
  },
  {
    id: "r2-mutual-recursion", title: ["互递归解析带符号的项","Mutually recursive parsing"],
    task: ["跟踪括号如何触发递归。查看返回时的游标与求值。","Follow the cursor and pending negations through nested parser frames."],
    observation: ["每层负号在返回时取反。","Negation is applied as each recursive frame returns."],
    view: "calls", topic: "recursion-stack", language: "python", level: "高级",
    choices: [["单层负号","Single negation"],["嵌套负号","Nested negation"]],
    source: alternate => `s = ${alternate ? "\"-(-(3))\"" : "\"-(3)\""}
def term(i):
    if s[i] == '-':
        v, j = term(i+1)
        return -v, j
    return atom(i)
def atom(i):
    if s[i] == '(':
        v, j = term(i+1)
        return v, j+1
    return int(s[i]), i+1
print(term(0))`,
  },
  {
    id: "r2-pruning", title: ["分支定界何时能剪枝","Pruning a search tree"],
    task: ["两个版本求相同最优值。记录访问次数，解释上界如何缩小搜索树。","Compare call counts and the optimum with an admissible bound."],
    observation: ["可行上界剪去无望分支。","The admissible bound skips branches that cannot improve the incumbent."],
    view: "calls", topic: "recursion-stack", language: "python", level: "高级",
    choices: [["完整搜索","Full search"],["上界剪枝","Apply bound"]],
    source: alternate => `values = [5,3,2]
visits = best = 0
def explore(i, total):
    global visits, best
    visits += 1
    if total > 7: return
    best = max(best, total)
    if i == len(values): return
    if ${alternate ? "total + sum(values[i:]) <= best" : "False"}: return
    explore(i+1,total+values[i])
    explore(i+1,total)
explore(0,0)
print(best, visits)`,
  },
  {
    id: "r2-rollback", title: ["回溯时怎样归还共享资源","Rollback of a shared reservation"],
    task: ["跟踪失败分支占用的座位。比较撤销前后的可行解。","Trace a failed reservation and check whether the next branch can reuse it."],
    observation: ["撤销占用后才可重试。","Rolling back the failed reservation keeps alternatives available."],
    view: "references", topic: "python-aliasing", language: "python", level: "高级",
    choices: [["忘记撤销","Keep reservation"],["还原座位","Roll back"]],
    source: alternate => `taken = set()
def assign(i):
    if i == 2: return True
    for seat in [[1,2],[1]][i]:
        if seat in taken: continue
        taken.add(seat)
        if assign(i+1): return True
        ${alternate ? "taken.remove(seat)" : "pass"}
    return False
print(assign(0), sorted(taken))`,
  },
  {
    id: "r2-copy-protocol", title: ["自定义快照隔离可写字段","Custom copy protocol"],
    task: ["复制含配置和缓存的对象。改写副本，辨别哪些字段需要隔离。","Mutate the copied session and compare the cache contents."],
    observation: ["复制缓存后写入才隔离。","A separate cache prevents a copied session from mutating the original."],
    view: "references", topic: "python-aliasing", language: "python", level: "进阶",
    choices: [["共享缓存","Share cache"],["隔离缓存","Copy cache"]],
    source: alternate => `from copy import copy
class Session:
    def __copy__(self):
        other = Session()
        other.cache = ${alternate ? "self.cache.copy()" : "self.cache"}
        return other
s = Session()
s.cache = [4]
t = copy(s)
t.cache.append(9)
print(s.cache,t.cache)`,
  },
  {
    id: "r2-exception-chain", title: ["重新抛出异常的因果链","Explicit exception chaining"],
    task: ["在处理器里改抛另一类型。检查原因和上下文分别指向谁。","Inspect the explicit cause and implicit context of the replacement error."],
    observation: ["显式原因和隐式上下文分别记录。","The explicit cause and implicit context are recorded separately."],
    view: "calls", topic: "recursion-stack", language: "python", level: "高级",
    choices: [["隐式上下文","Implicit context"],["显式原因","Explicit cause"]],
    source: alternate => `def decode():
    try:
        int('x')
    except ValueError as cause:
        raise RuntimeError('record')${alternate ? " from cause" : ""}
try:
    decode()
except RuntimeError as e:
    print(type(e.__cause__).__name__,type(e.__context__).__name__)`,
  },
  {
    id: "r2-sentinel", title: ["迭代读取的哨兵与空块","Callable sentinel iteration"],
    task: ["比较按值停止与按耗尽停止。跟踪哨兵后的块是否被消耗。","Check which block remains after sentinel-based termination."],
    observation: ["遇到哨兵会消耗该项并停止。","Sentinel iteration consumes the sentinel and leaves later values unread."],
    view: "flow", topic: "python-aliasing", language: "python", level: "进阶",
    choices: [["遇空即停","Stop at empty"],["读到结尾","Read to end"]],
    source: alternate => `chunks = iter(['ab','','cd'])
read = lambda: next(chunks, None)
seen = []
for part in iter(read, ${alternate ? "None" : "''"}):
    seen.append(part)
print(seen, next(chunks,None))`,
  },
  {
    id: "r2-cpp-weak", title: ["弱引用能否延长寿命","Weak versus shared ownership"],
    task: ["对比保留和释放强引用。检查弱引用的过期标记，再核对析构时刻。","Keep or release the strong owner. Compare weak expiration with the actual destructor event."],
    observation: ["弱引用不延长对象寿命。","A weak pointer does not keep the managed object alive."],
    view: "references", topic: "cpp-raii", language: "cpp", level: "高级",
    choices: [["保留强引用","Keep owner"],["只留弱引用","Release owner"]],
    source: alternate => `#include <memory>
#include <cstdio>
struct Token { ~Token(){std::puts("destroy");} };
int main(){
 std::shared_ptr<Token> a(new Token);
 std::weak_ptr<Token> observer = a;
 ${alternate ? "a.reset();" : "(void)a;"}
 std::printf("expired %d\\n", int(observer.expired()));
}`,
  },
  {
    id: "r2-cpp-slicing", title: ["按值传参如何切片","Object slicing on a value parameter"],
    task: ["检查形参的动态类型。比较同一虚调用的结果。","Trace virtual dispatch after copying the parameter or binding a reference."],
    observation: ["值传递只复制基类部分。","A base parameter passed by value contains only the base subobject."],
    view: "calls", topic: "cpp-raii", language: "cpp", level: "高级",
    choices: [["传对象值","By value"],["传常引用","By reference"]],
    source: alternate => `#include <cstdio>
struct Base { virtual int kind() const {return 1;} };
struct Leaf : Base { int kind() const override {return 7;} };
int observe(${alternate ? "const Base&" : "Base"} item) {return item.kind();}
int main(){
 Leaf item;
 std::printf("%d\\n",observe(item));
}`,
  },
  {
    id: "r2-cpp-array-unwind", title: ["构造失败时哪些成员析构","Partial construction rollback"],
    task: ["第二个成员抛错。找出已完成构造的对象及逆序清理边界。","Identify which subobjects finish construction and which destructors run."],
    observation: ["只清理已完成构造的成员。","Only fully constructed members are destroyed during unwinding."],
    view: "calls", topic: "cpp-raii", language: "cpp", level: "高级",
    choices: [["完整构造","Construct both"],["构造失败","Fail in member"]],
    source: alternate => `#include <cstdio>
struct Part {
 int id;
 Part(int i):id(i){if(i==2 && ${alternate ? "true" : "false"}) throw i; std::printf("+%d\\n",i);}
 ~Part(){std::printf("-%d\\n",id);}
};
struct Pair { Part a{1}; Part b{2}; };
int main(){
 try {Pair pair; std::puts("ready");}
 catch(int i){std::printf("caught %d\\n",i);}
}`,
  },
  {
    id: "r2-c-indirect", title: ["用二级指针摘除表头","Unlinking through a pointer to a pointer"],
    task: ["跟踪链接槽的地址。比较跳过表头与改写调用方表头。","Inspect the caller's head after advancing a local alias or replacing the link."],
    observation: ["改写链接槽会改变调用方表头。","Replacing the link slot updates the caller's head pointer."],
    view: "references", topic: "c-pass-by-value", language: "c", level: "高级",
    choices: [["只移动局部指针","Advance local"],["改写链接槽","Replace link"]],
    source: alternate => `#include <stdio.h>
struct Node {int value; struct Node *next;};
void unlink_head(struct Node **slot){
 struct Node *head = *slot;
 ${alternate ? "*slot = head->next;" : "head = head->next;"}
}
int main(){
 struct Node b={8,0}, a={3,&b};
 struct Node *head=&a;
 unlink_head(&head);
 printf("%d\\n",head->value);
}`,
  },
  {
    id: "r2-c-overlap", title: ["重叠区间如何安全搬移","Moving overlapping ranges"],
    task: ["在同一数组右移三格数据。逐步对比前向覆盖与反向拷贝。","Track the source cell before each overlapping write."],
    observation: ["反向搬移能保留未读源值。","Copying backward protects still-unread values when shifting right."],
    view: "cells", topic: "c-pass-by-value", language: "c", level: "进阶",
    choices: [["从左往右","Forward"],["从右往左","Backward"]],
    source: alternate => `#include <stdio.h>
int main(){
 int a[]={1,2,3,4};
 for(int k=0;k<3;k++){
  int i=${alternate ? "2-k" : "k"};
  a[i+1]=a[i];
 }
 printf("%d %d %d %d\\n",a[0],a[1],a[2],a[3]);
}`,
  },
];
