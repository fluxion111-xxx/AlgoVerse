import type { Foundation } from "./programFoundations";

export const capstonePrograms: (Foundation & { expected: readonly [string, string] })[] = [
  {
    id:"cap-c-flex-array", language:"c", topic:"c-allocation-ownership", view:"values", level:"高级",
    title:["柔性数组的逻辑长度","Flexible array storage and logical extent"], task:["增加元素数。比较头和尾字节。","Increase the element count and trace header versus trailing bytes."],
    observation:["sizeof 只计算固定部分。","sizeof covers the fixed-size header."], choices:[["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => "#include <stdio.h>\n#include <stdlib.h>\nstruct batch {size_t count; unsigned char values[];};\nint main(void){\n size_t n=@CASE@;\n struct batch *p=malloc(sizeof(*p)+n);\n if(!p)return 1;\n p->count=n;\n for(size_t i=0;i<n;i++)p->values[i]=(unsigned char)(2+i);\n printf(\"%zu %zu %u\\n\",sizeof(*p),p->count,(unsigned)p->values[n-1]);\n free(p);\n}".replace("@CASE@",alternative?"6":"3"),
    expected:["8 3 4","8 6 7"],
  },
  {
    id:"cap-c-callback-state", language:"c", topic:"c-array-decay-length", view:"values", level:"高级",
    title:["函数指针携带独立上下文","Function-pointer callbacks carry caller state"], task:["切换过滤器。追踪同循环的回调。","Switch the callback and trace filtering over the same loop."],
    observation:["上下文指针由调用端传入。","The caller supplies each callback's own context."], choices:[["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => "#include <stdio.h>\ntypedef int (*Accept)(int,int*);\nint even(int x,int *cut){return x>=*cut && x%2==0;}\nint odd(int x,int *cut){return x>=*cut && x%2==1;}\nint collect(Accept accept,int* context){\n int hits=0;\n for(int i=0;i<8;i++)hits+=accept(i,context);\n return hits;\n}\nint main(void){int floor=3;printf(\"%d\\n\",collect(@CASE@,&floor));}".replace("@CASE@",alternative?"odd":"even"),
    expected:["2","3"],
  },
  {
    id:"cap-c-memmove-overlap", language:"c", topic:"c-array-decay-length", view:"values", level:"高级",
    title:["重叠区域应选复制方向","Overlap-safe copying and write direction"], task:["右移重叠字节。跟踪源被改写。","Move overlapping bytes right and trace overwritten sources."],
    observation:["右移时需先保护右侧数据。","When shifting right, right-hand source bytes need protection first."], choices:[["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => "#include <stdio.h>\n#include <string.h>\nint main(void){\n char text[]=\"ABCDE\";\n @CASE@\n puts(text);\n}".replace("@CASE@",alternative?"memmove(text+1,text,4);":"for(int i=0;i<4;i++)text[1+i]=text[i];"),
    expected:["AAAAA","AABCD"],
  },
  {
    id:"cap-c-pool-free-list", language:"c", topic:"c-allocation-ownership", view:"values", level:"高级",
    title:["空闲链表回收槽位","Reusing a slot through a free list"], task:["释放中间槽。对照下次分配索引。","Free one slot and trace the next allocation index."],
    observation:["空闲链接覆盖已释放槽。","A free-list link can occupy each returned slot."], choices:[["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => "#include <stdio.h>\nint main(void){\n int next[]={1,2,3,-1};\n int freeHead=0;\n int a=freeHead;freeHead=next[a];\n int b=freeHead;freeHead=next[b];\n if(@CASE@){next[a]=freeHead;freeHead=a;}\n int c=freeHead;freeHead=next[c];\n printf(\"%d %d %d\\n\",a,b,c);\n}".replace("@CASE@",alternative?"1":"0"),
    expected:["0 1 2","0 1 0"],
  },
  {
    id:"cap-c-signed-conversion", language:"c", topic:"c-array-decay-length", view:"values", level:"高级",
    title:["混合符号比较的转换","Usual arithmetic conversions in comparisons"], task:["让负数与无符号量比较。","Compare a negative operand with signed versus unsigned bounds."],
    observation:["同级无符号类型吸收负数。","The same-rank unsigned type absorbs the negative operand."], choices:[["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => "#include <stdio.h>\nint main(void){\n int delta=-1;\n unsigned int limit=8;\n if(delta<@CASE@)puts(\"inside\");\n else puts(\"outside\");\n}".replace("@CASE@",alternative?"limit":"(int)limit"),
    expected:["inside","outside"],
  },
  {
    id:"cap-c-bit-rotation", language:"c", topic:"c-array-decay-length", view:"values", level:"高级",
    title:["带回卷的循环移位","A rotate wraps the departing byte"], task:["比较丢弃最高位与回卷。","Compare a left byte shift with a rotate that wraps the departing bit."],
    observation:["循环移位保留被移出位。","Rotation reinstates the bit that leaves the word."], choices:[["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => "#include <stdio.h>\n#include <stdint.h>\nint main(void){\n uint8_t source=129;\n uint8_t shifted=(uint8_t)(source<<1);\n uint8_t added=(uint8_t)(source>>7);\n printf(\"%u\\n\",(unsigned)@CASE@);\n}".replace("@CASE@",alternative?"(shifted|added)":"shifted"),
    expected:["2","3"],
  },
  {
    id:"cap-c-embedded-nul", language:"c", topic:"array-indexing", view:"values", level:"高级",
    title:["二进制负载含有空字节","Binary I/O with embedded zero bytes"], task:["比较面向字符串和按长度写入。","Compare string length with a length-delimited payload containing an embedded NUL."],
    observation:["存储字节数与字符串长度不同。","Storage length and C string length are distinct."], choices:[["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => "#include <stdio.h>\n#include <string.h>\nint main(void){\n unsigned char data[]={0x51,0,0x59,0x5a};\n size_t len=@CASE@;\n unsigned sum=0;\n for (size_t i=0;i<len;i++) sum+=data[i];\n printf(\"%zu %u\\n\",len,sum);\n}".replace("@CASE@",alternative?"sizeof data":"strlen((const char*)data)"),
    expected:["1 81","4 260"],
  },
  {
    id:"cap-c-tagged-flags", language:"c", topic:"c-array-decay-length", view:"values", level:"高级",
    title:["掩码更新保留无关位","Masked updates preserve unrelated fields"], task:["改中间字段。观察两侧位。","Update a middle field and check both surrounding fields."],
    observation:["先清后填避免沾连旧位。","Clear the destination field before inserting new bits."], choices:[["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => "#include <stdio.h>\nint main(void){\n unsigned packed=0xB9;\n unsigned field=1u<<2;\n unsigned result=@CASE@;\n printf(\"%02x\\n\",result);\n}".replace("@CASE@",alternative?"(packed&~0xCu)|field":"packed|field"),
    expected:["bd","b5"],
  },
  {
    id:"cap-cpp-elision", language:"cpp", topic:"cpp-copy-move", view:"calls", level:"高级",
    title:["保证的拷贝省略与移动","Guaranteed copy elision versus an xvalue"], task:["改返回表达式。数移动构造。","Return a prvalue or an xvalue and count moves."],
    observation:["纯右值直接构造返回对象。","A prvalue initializes the returned object directly."], choices:[["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => "#include <cstdio>\n#include <utility>\nstruct Ticket {\n  Ticket() { std::puts(\"create\"); }\n  Ticket(Ticket&&) { std::puts(\"move\"); }\n};\nTicket issue() { return @CASE@; }\nint main() { Ticket x = issue(); std::puts(\"ready\"); }".replace("@CASE@",alternative?"std::move(Ticket{})":"Ticket{}"),
    expected:["create\nready","create\nmove\nready"],
  },
  {
    id:"cap-cpp-unique-release", language:"cpp", topic:"cpp-unique-shared-ownership", view:"calls", level:"高级",
    title:["释放指针后由谁删除","Unique ownership release versus reset"], task:["对照 release 和 reset 的析构时刻。","Compare destruction timing after release and reset."],
    observation:["release 归还裸指针。","release transfers destruction responsibility to the caller."], choices:[["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => "#include <cstdio>\n#include <memory>\nstruct Ticket { ~Ticket(){std::puts(\"drop\");} };\nint main(){\n  auto t=std::make_unique<Ticket>();\n  Ticket* saved=nullptr;\n  @CASE@\n  std::puts(\"checkpoint\");\n  delete saved;\n}".replace("@CASE@",alternative?"saved=t.release();":"t.reset();"),
    expected:["drop\ncheckpoint","checkpoint\ndrop"],
  },
  {
    id:"cap-cpp-scope-exception", language:"cpp", topic:"cpp-raii", view:"calls", level:"高级",
    title:["子对象构造失败的反向清理","Partial construction unwinds members"], task:["在第二个成员构造中抛错。","Throw from the second member and follow unwinding."],
    observation:["只析构已完成构造的成员。","Only fully constructed subobjects are destroyed."], choices:[["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => "#include <cstdio>\nstruct Part {\n  int id;\n  Part(int n):id(n) {\n    std::printf(\"start %d\\n\",id);\n    if(id==2 && @CASE@) throw id;\n  }\n  ~Part(){ std::printf(\"end %d\\n\",id); }\n};\nstruct Pair { Part a{1}; Part b{2}; };\nint main(){\n  try { Pair p;std::puts(\"ready\"); }\n  catch(int n) { std::printf(\"caught %d\\n\",n); }\n}".replace("@CASE@",alternative?"true":"false"),
    expected:["start 1\nstart 2\nready\nend 2\nend 1","start 1\nstart 2\nend 1\ncaught 2"],
  },
  {
    id:"cap-cpp-dispatch-ctor", language:"cpp", topic:"cpp-copy-move", view:"calls", level:"高级",
    title:["构造阶段的虚调用限制","Virtual dispatch while constructing a base"], task:["比较基类构造时和完成后。","Compare a virtual call in construction with one on the complete object."],
    observation:["基类构造只调用基类实现。","Base construction limits virtual dispatch to the base subobject."], choices:[["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => "#include <cstdio>\nstruct Base {\n  Base(){ if(@CASE@) run(); }\n  virtual void run(){std::puts(\"base\");}\n};\nstruct Derived:Base {\n  void run() override { std::puts(\"child\"); }\n};\nint main(){ Derived x; x.run(); }".replace("@CASE@",alternative?"true":"false"),
    expected:["child","base\nchild"],
  },
  {
    id:"cap-cpp-default-dispatch", language:"cpp", topic:"cpp-copy-move", view:"calls", level:"高级",
    title:["虚函数默认实参静态绑定","Virtual overrides and static default arguments"], task:["替换引用的静态类型。","Change the static type while calling the same final override."],
    observation:["默认参数由静态类型提供。","Defaults are supplied by the call site's static type."], choices:[["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => "#include <cstdio>\nstruct Base { virtual void run(int x=2){ std::printf(\"base %d\\n\",x); } };\nstruct Child:Base { void run(int x=7) override { std::printf(\"child %d\\n\",x); } };\nint main(){ Child child; @CASE@& ref=child; ref.run(); }".replace("@CASE@",alternative?"Child":"Base"),
    expected:["child 2","child 7"],
  },
  {
    id:"cap-cpp-slicing", language:"cpp", topic:"cpp-copy-move", view:"calls", level:"高级",
    title:["按值保存切掉派生部分","Object slicing versus reference storage"], task:["按值与按引用各保存一次。","Store the derived object by value and by reference."],
    observation:["基类副本具有自己的动态类型。","A base copy has its own dynamic type."], choices:[["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => "#include <cstdio>\nstruct Base { virtual int run(){return 2;} };\nstruct Child:Base { int run() override {return 9;} };\nint main(){Child child; @CASE@ view=child; std::printf(\"%d\\n\",view.run());}".replace("@CASE@",alternative?"Base&":"Base"),
    expected:["2","9"],
  },
  {
    id:"cap-cpp-const-forward", language:"cpp", topic:"cpp-template-deduction", view:"calls", level:"高级",
    title:["转发时保留实参类别","Preserving value category during forwarding"], task:["切换普通传参与完美转发。","Compare named-reference passing with perfect forwarding."],
    observation:["具名右值引用表达式是左值。","A named rvalue reference is an lvalue expression."], choices:[["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => "#include <cstdio>\n#include <utility>\nvoid pick(int&){std::puts(\"lvalue\");}\nvoid pick(int&&){std::puts(\"rvalue\");}\ntemplate<class T> void relay(T&& value){pick(@CASE@);}\nint main(){int number=2;relay(number);relay(4);}".replace("@CASE@",alternative?"std::forward<T>(value)":"value"),
    expected:["lvalue\nlvalue","lvalue\nrvalue"],
  },
  {
    id:"cap-cpp-union-members", language:"cpp", topic:"cpp-copy-move", view:"calls", level:"高级",
    title:["受控切换联合体活跃成员","Changing a tagged union's active member"], task:["切换字段类型。检查标签和读数。","Activate another field and inspect tag-dependent access."],
    observation:["标签声明目前可读的字段。","The tag identifies the field the program may read."], choices:[["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => "#include <cstdio>\nunion Data {int count; double voltage;};\nint main(){\n  Data cell{};\n  bool analog=@CASE@;\n  if(analog){ cell.voltage=3.5; } else { cell.count=9; }\n  if(analog) std::printf(\"voltage %.1f\\n\",cell.voltage);\n  else std::printf(\"count %d\\n\",cell.count);\n  std::printf(\"bytes %zu\\n\",sizeof(cell));\n}".replace("@CASE@",alternative?"true":"false"),
    expected:["count 9\nbytes 8","voltage 3.5\nbytes 8"],
  },
  {
    id:"cap-cpp-init-order", language:"cpp", topic:"cpp-copy-move", view:"calls", level:"高级",
    title:["初始化列表顺序与成员声明","Actual initialization follows declaration order"], task:["交换初始化列表。核对构造顺序。","Swap initializer text order while retaining declaration order."],
    observation:["构造次序由成员声明决定。","Members are initialized in declaration order."], choices:[["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => "#include <cstdio>\nstruct Note{explicit Note(int id){std::printf(\"%d\\n\",id);}};\nstruct Frame{@CASE@ explicit Frame(): b(2),a(1){}};\nint main(){Frame f;}".replace("@CASE@",alternative?"Note b,a;":"Note a,b;"),
    expected:["1\n2","2\n1"],
  },
  {
    id: "cap-descriptor", topic: "recursion-stack", language: "python", view: "references", level: "高级",
    title: ["动态字段是否得到命名","Descriptor setup after a class is created"],
    task: ["追加描述符。核对命名时机。","Attach a descriptor after class creation and trace whether its name gets initialized."],
    observation: ["类创建时自动调用命名钩子。","Automatic naming occurs during class creation."],
    choices: [["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternate => "class Field:\n    def __set_name__(self, owner, name):\n        self.label = name\n    def __get__(self, obj, owner):\n        return self.label\nclass Row:\n    original = Field()\nreplacement = Field()\nRow.late = replacement\n@INIT@\ntry:\n    print(Row().original, Row().late)\nexcept AttributeError:\n    print('unnamed')".replace("@INIT@",alternate?"replacement.__set_name__(Row, 'late')":"pass"),
    expected: ["unnamed","original late"],
  },
  {
    id: "cap-super-chain", topic: "recursion-stack", language: "python", view: "calls", level: "高级",
    title: ["协作式超类调用链","Cooperative superclass dispatch"], task: ["沿调用栈检查共享基类。","Inspect how cooperative calls reach the shared base."],
    observation: ["super 沿线性化链查找。","super follows the linearized method order."], choices: [["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => `class Root:
    def walk(self):
        return ['root']
class Left(Root):
    def walk(self):
        return ['left'] + @CALL@
class Right(Root):
    def walk(self):
        return ['right'] + super().walk()
class Leaf(Left, Right):
    pass
print(Leaf().walk())`.replace("@CALL@", alternative ? "Root.walk(self)" : "super().walk()"),
    expected: ["['left', 'right', 'root']","['left', 'root']"],
  },
  {
    id: "cap-hash-contract", topic: "hash-table-load-factor", language: "python", view: "references", level: "高级",
    title: ["哈希键改变后的失联","Mutating a key after insertion"], task: ["改变键的字段。追踪字典查找。","Mutate a key and trace dictionary lookup."],
    observation: ["散列值需在驻留期间稳定。","The hash must stay stable while a key resides in a table."], choices: [["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => `class Key:
    def __init__(self):
        self.code = 1
    def __hash__(self):
        return @HASH@
key = Key()
table = {key: 'present'}
key.code = 4
print(table.get(key, 'lost'), len(table))`.replace("@HASH@", alternative ? "self.code" : "1"),
    expected: ["present 1","lost 1"],
  },
  {
    id: "cap-memo-key", topic: "recursion-stack", language: "python", view: "calls", level: "高级",
    title: ["缓存键忽略环境版本","Memoization with a hidden dependency"], task: ["改汇率后再查询一遍。","Repeat a lookup after the rate changes."],
    observation: ["缓存键必须涵盖环境版本。","Memoization keys must include the dependent version."], choices: [["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => `from functools import lru_cache
rate = 2
@lru_cache(None)
def quote(amount, version):
    return amount * rate
print(quote(4, rate))
rate = 3
print(quote(4, @KEY@))`.replace("@KEY@", alternative ? "rate" : "2"),
    expected: ["8\n8","8\n12"],
  },
  {
    id: "cap-context-escape", topic: "recursion-stack", language: "python", view: "calls", level: "高级",
    title: ["上下文退出吞掉异常","Exception suppression in context exit"], task: ["切换退出值。检查异常去向。","Change the exit value and trace where the exception goes."],
    observation: ["真值会抑制异常传播。","A truthy exit result suppresses propagation."], choices: [["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => `class Guard:
    def __enter__(self):
        return self
    def __exit__(self, kind, error, trace):
        print(kind.__name__)
        return @KEEP@
try:
    with Guard():
        raise ValueError('bad')
    print('continued')
except ValueError:
    print('caught')`.replace("@KEEP@", alternative ? "True" : "False"),
    expected: ["ValueError\ncaught","ValueError\ncontinued"],
  },
  {
    id: "cap-generator-close", topic: "recursion-stack", language: "python", view: "calls", level: "高级",
    title: ["关闭期间能否再次产出","Yielding during generator shutdown"],
    task: ["让清理分支尝试再次产出。","Make the shutdown handler yield another item and follow the resulting exception."],
    observation: ["关闭要求生成器结束。","Generator close expects termination and raises if the generator yields again."],
    choices: [["结束生成器","Original approach"],["再次产出","Compare alternative"]],
    source: alternate => "def stream():\n    try:\n        yield 'up'\n    except GeneratorExit:\n        @EXIT@\nobserver = stream()\nprint(next(observer))\ntry:\n    observer.close()\n    print('closed')\nexcept RuntimeError:\n    print('rejected')\n    observer.close()".replace("@EXIT@",alternate?"yield 'more'":"return"),
    expected: ["up\nclosed","up\nrejected"],
  },
  {
    id: "cap-iter-strict", topic: "recursion-stack", language: "python", view: "flow", level: "进阶",
    title: ["不等长流的尾项丢失","Strict zip exposes a truncated input stream"], task: ["给两条流不同长度。比较尾项。","Detect an incomplete paired input stream."],
    observation: ["严格模式报告长度差。","Strict mode reports unequal input lengths."], choices: [["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => `names = iter(['A', 'B', 'C'])
counts = iter([3, 8])
try:
    for name, value in zip(names, counts, strict=@FLAG@):
        print(name, value)
    print('complete')
except ValueError:
    print('unpaired')`.replace("@FLAG@", alternative ? "True" : "False"),
    expected: ["A 3\nB 8\ncomplete","A 3\nB 8\nunpaired"],
  },
  {
    id: "cap-cyclic-copy", topic: "recursion-stack", language: "python", view: "references", level: "高级",
    title: ["循环对象复制的自引用","Copying cyclic object graphs"], task: ["比较副本的回边指向。","Follow the copy's back edge and observe its destination."],
    observation: ["深复制按地址保存映射。","Deep copying memoizes already copied nodes."], choices: [["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => `from copy import copy, deepcopy
node = ['root']
node.append(node)
result = @COPY@(node)
print(result is node, result[1] is node, result[1] is result)`.replace("@COPY@", alternative ? "deepcopy" : "copy"),
    expected: ["False True False","False False True"],
  },
  {
    id: "cap-dataclass-compare", topic: "recursion-stack", language: "python", view: "flow", level: "高级",
    title: ["排序键与载荷隔离","Dataclass ordering with opaque payloads"], task: ["制造排序键平局。判断载荷能否参与。","Create tied priorities and see whether payload comparison is attempted."],
    observation: ["载荷可排除在生成的比较外。","Generated comparisons can omit opaque payloads."], choices: [["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => `from dataclasses import dataclass, field
@dataclass(order=True)
class Job:
    priority: int
    payload: dict = field(compare=@P@)
a = Job(1, {'x': 2})
b = Job(1, {'x': 9})
try:
    print(a < b, a == b)
except TypeError:
    print('opaque')`.replace("@P@", alternative ? "False" : "True"),
    expected: ["opaque","False True"],
  },
  {
    id: "cap-scan-order", topic: "recursion-stack", language: "python", view: "flow", level: "进阶",
    title: ["合并区间的回看错误","Interval sweep needs sorted starts"], task: ["打乱输入。观察被遮住的起点。","Shuffle intervals and inspect the lost leftmost endpoint."],
    observation: ["扫描维护最靠右的开放端。","A sorted sweep keeps a monotone frontier."], choices: [["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => `data = [(7,9),(1,8),(10,12)]
merged = []
for start, end in @DATA@:
    if merged and start <= merged[-1][1]:
        merged[-1][1] = max(merged[-1][1], end)
    else:
        merged.append([start, end])
print(merged)`.replace("@DATA@", alternative ? "sorted(data)" : "data"),
    expected: ["[[7, 9], [10, 12]]","[[1, 9], [10, 12]]"],
  },
  {
    id: "cap-exception-cause", topic: "recursion-stack", language: "python", view: "calls", level: "高级",
    title: ["异常转换的因果链","Exception translation with causal provenance"], task: ["改抛业务异常。检查原始原因。","Translate an exception and inspect its cause."],
    observation: ["from 保留明确因果链接。","An explicit cause preserves translation provenance."], choices: [["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => `try:
    try:
        int('bad')
    except ValueError as origin:
        raise RuntimeError('invalid packet') from @CAUSE@
except RuntimeError as err:
    print(type(err.__cause__).__name__,type(err.__context__).__name__)`.replace("@CAUSE@", alternative ? "origin" : "None"),
    expected: ["NoneType ValueError","ValueError ValueError"],
  },
  {
    id: "cap-heap-counter", topic: "binary-heap", language: "python", view: "flow", level: "高级",
    title: ["稳定优先队列的平局键","Stable priority queues with incomparable payloads"], task: ["放入同优先级载荷。","Insert tied jobs with deliberately incomparable payloads."],
    observation: ["递增序号稳定处理平局。","A sequence counter resolves equal priorities in arrival order."], choices: [["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => `from heapq import heappush, heappop
jobs = []
try:
    for index, name in enumerate(['a','b']):
        heappush(jobs, (1, @ORDER@, {'job':name}))
    print(heappop(jobs)[2]['job'])
except TypeError:
    print('ambiguous')`.replace("@ORDER@", alternative ? "index" : "0"),
    expected: ["ambiguous","a"],
  },
  {
    id: "cap-merge-lazy", topic: "recursion-stack", language: "python", view: "calls", level: "高级",
    title: ["流式归并的预读预算","Bounded lookahead in streaming merge"], task: ["只取三项。观察源流读数。","Take three outputs and count consumption from each stream."],
    observation: ["归并只预读必要前沿。","Lazy merging reads only the necessary frontier."], choices: [["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => `from heapq import merge
from itertools import islice
reads = [0,0]
def stream(k, values):
    for item in values:
        reads[k] += 1
        yield item
left = stream(0,[1,3,5,7])
right = stream(1,[2,4,6,8])
out = list(islice(@MERGE@, 3))
print(out, reads)`.replace("@MERGE@", alternative ? "iter(sorted([*left,*right]))" : "merge(left,right)"),
    expected: ["[1, 2, 3] [2, 2]","[1, 2, 3] [4, 4]"],
  },
  {
    id: "cap-stable-keys", topic: "comparison-sort-decision-tree", language: "python", view: "values", level: "高级",
    title: ["连续稳定排序的主次颠倒","Primary order in stable multi-pass sorting"], task: ["交换两次排序的顺序。","Reverse the two stable sorting passes."],
    observation: ["后排字段成为主键。","The last stable pass supplies the primary key."], choices: [["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => `records = [(2,8,'A'),(1,7,'B'),(2,3,'C'),(1,1,'D')]
a, b = @KEYS@
records.sort(key=lambda row:row[a])
records.sort(key=lambda row:row[b])
print(''.join(row[2] for row in records))`.replace("@KEYS@", alternative ? "(0,1)" : "(1,0)"),
    expected: ["DBCA","DCBA"],
  },
  {
    id: "cap-binary-boundary", topic: "loop-invariants", language: "python", view: "values", level: "进阶",
    title: ["重复键的两个插入边界","Insertion bounds around duplicate keys"], task: ["找到重复区的两条边界。","Find the two insertion boundaries of a duplicate run."],
    observation: ["上界位于最后副本后。","The upper boundary follows the last equal key."], choices: [["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => `from bisect import bisect_left, bisect_right
arr = [1,4,4,4,8]
i = @LOOKUP@(arr,4)
arr.insert(i, 5)
print(i,arr)`.replace("@LOOKUP@", alternative ? "bisect_right" : "bisect_left"),
    expected: ["1 [1, 5, 4, 4, 4, 8]","4 [1, 4, 4, 4, 5, 8]"],
  },
  {
    id: "cap-partial-pop", topic: "recursion-stack", language: "python", view: "calls", level: "高级",
    title: ["迭代异常后的部分消费","An iterator after a consumer fails"], task: ["消费中抛错。检查下一项。","Fail mid-consumption and inspect the next item."],
    observation: ["迭代器不会自动回滚。","A raised consumer error does not rewind an iterator."], choices: [["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => `source = iter([10,20,30,40])
def consume(active):
    print(next(active))
    raise ValueError('stop')
try:
    consume(@SOURCE@)
except ValueError:
    print(next(source))`.replace("@SOURCE@", alternative ? "iter([10,20,30,40])" : "source"),
    expected: ["10\n20","10\n10"],
  },
  {
    id: "cap-tuple-pattern", topic: "recursion-stack", language: "python", view: "calls", level: "高级",
    title: ["模式变化触发属性读取","Pattern matching can invoke property access"], task: ["只改模式。数属性访问次数。","Change the pattern and count property accesses."],
    observation: ["位置匹配会读取预设属性。","Positional matching reads the declared attributes."], choices: [["原方案","Original approach"],["改用对照方案","Compare alternative"]],
    source: alternative => `class Message:
    __match_args__ = ('code',)
    reads = 0
    @property
    def code(self):
        self.reads += 1
        return 4
msg = Message()
match msg:
    case @PAT@:
        print('matched',msg.reads)`.replace("@PAT@", alternative ? "Message(4)" : "Message()"),
    expected: ["matched 0","matched 1"],
  },
];
