import type { Foundation } from "./programFoundations";

const originalDeepCases: Foundation[] = [
  {
    id: "python-generator-delegation", title: ["生成器委派与暂停", "Generator delegation and suspension"],
    task: ["逐步跟进两级生成器。比较只取两项与取完全部。", "Step through two generator frames. Compare taking two items with draining the iterator."],
    topic: "python-yield-from-delegation", view: "calls", language: "python", level: "高级",
    choices: [["只取两项", "Take two items"], ["取完全部", "Drain the iterator"]],
    source: drain => `def inner():
    yield 4
    yield 7

def outer():
    yield 1
    yield from inner()
    yield 9

items = outer()
values = []
for index in range(${drain ? 4 : 2}):
    values.append(next(items))
print(values)
`,
  },
  {
    id: "python-overlapping-recursion", title: ["重复子问题与记忆化", "Overlapping calls and memoization"],
    task: ["切换缓存。跟踪递归帧，对比实际调用次数。", "Toggle the memo table, follow recursive frames, and compare measured call counts."],
    topic: "dp-state-transition", view: "calls", language: "python", level: "高级",
    choices: [["逐次递归", "Recompute branches"], ["缓存子问题", "Memoize subproblems"]],
    source: cache => `memo = {}
calls = 0

def choose(n, k):
    global calls
    calls += 1
    if k == 0 or k == n:
        return 1
    key = (n, k)
    if ${cache ? "key in memo" : "False"}:
        return memo[key]
    first = choose(n - 1, k - 1)
    second = choose(n - 1, k)
    memo[key] = first + second
    return memo[key]

answer = choose(5, 2)
print(answer, calls)
`,
  },
  {
    id: "c-one-past-traversal", title: ["尾后指针与半开区间", "One-past pointer and a half-open range"],
    task: ["比较空区间与满区间。观察指针何时停止解引用。", "Compare an empty range with a full range. Inspect when pointer dereferences stop."],
    topic: "c-pointer-one-past", view: "references", language: "c", level: "进阶",
    choices: [["遍历全部", "Traverse the full range"], ["空区间", "Traverse an empty range"]],
    source: empty => `#include <stdio.h>
int main(void) {
    int values[] = {3, 6, 9};
    int *end = values + 3;
    int *cursor = ${empty ? "end" : "values"};
    int sum = 0;
    while (cursor != end) {
        sum += *cursor;
        ++cursor;
    }
    printf("%d %td\\n", sum, cursor - values);
    return 0;
}
`,
  },
  {
    id: "c-resize-owned-buffer", title: ["扩容与堆对象所有权", "Resizing an owned heap buffer"],
    task: ["跟踪分配、扩容和释放。比较两种大小下保留的前缀。", "Follow allocation, resizing and release. Compare the preserved prefix for both sizes."],
    topic: "c-realloc-temporary-pointer", view: "references", language: "c", level: "高级",
    choices: [["扩至四格", "Grow to four cells"], ["缩至一格", "Shrink to one cell"]],
    source: shrink => `#include <stdio.h>
#include <stdlib.h>
int main(void) {
    int *buffer = malloc(2 * sizeof *buffer);
    if (buffer == NULL) return 1;
    buffer[0] = 17;
    buffer[1] = 33;
    size_t length = ${shrink ? 1 : 4};
    int *resized = realloc(buffer, length * sizeof *buffer);
    if (resized == NULL) {
        free(buffer);
        return 1;
    }
    buffer = resized;
    printf("%zu %d\\n", length, buffer[0]);
    free(buffer);
    return 0;
}
`,
  },
  {
    id: "cpp-transfer-owner", title: ["移动语义与资源转移", "Move semantics and ownership transfer"],
    task: ["对比移动构造与直接构造。检查移动后源对象。", "Compare moving a resource with constructing directly. Inspect the source after the move."],
    topic: "cpp-copy-move", view: "references", language: "cpp", level: "高级",
    choices: [["移动给目标", "Move into the target"], ["直接构造目标", "Construct the target directly"]],
    source: direct => `#include <cstdio>
#include <utility>
struct Buffer {
    int *data;
    explicit Buffer(int value) : data(new int(value)) {}
    Buffer(const Buffer&) = delete;
    Buffer(Buffer&& source) : data(source.data) { source.data = nullptr; }
    ~Buffer() { delete data; }
};
int main() {
    Buffer source(12);
    Buffer target(${direct ? "7" : "std::move(source)"});
    std::printf("%d %d\\n", source.data == nullptr, *target.data);
    return 0;
}
`,
  },
];

export const programReuseCases: Foundation[] = [
  { id: "python-closure-loop-binding", title: ["循环闭包何时读取变量", "Late binding in loop closures"],
    task: ["先建三个函数。再对照调用值。", "Create three functions and inspect what each reads when called."],
    topic: "loop-invariants", view: "calls", language: "python", level: "高级",
    choices: [["读取同一名字", "Read the shared name"], ["定义时保存值", "Bind the value at definition"]],
    source: bound => `def callbacks():
    work = []
    for n in [2, 4, 6]:
        work.append(${bound ? "lambda n=n: n" : "lambda: n"})
    return work

items = callbacks()
print([call() for call in items])` },
  { id: "python-generator-send", title: ["向暂停的生成器发送值", "Sending a value into a suspended generator"],
    task: ["跟踪 yield 两边的值。", "Follow values on both sides of a yield expression."],
    topic: "python-yield-from-delegation", view: "calls", language: "python", level: "高级",
    choices: [["next 补入 None", "Resume with next"], ["send 补入 7", "Send 7"]],
    source: send => `def channel():
    value = yield 3
    yield value

gen = channel()
print(next(gen))
print(${send ? "gen.send(7)" : "next(gen)"})` },
  { id: "python-iterator-exhaustion", title: ["同一个迭代器用完以后", "Reusing an exhausted iterator"],
    task: ["核对第二轮为何取不到值。", "Inspect why the second pass cannot read values from the same iterator."],
    topic: "python-yield-from-delegation", view: "values", language: "python", level: "进阶",
    choices: [["复用迭代器", "Reuse the iterator"], ["重建迭代器", "Create another iterator"]],
    source: fresh => `values = [5, 8, 13]
cursor = iter(values)
first = list(cursor)
second = list(${fresh ? "iter(values)" : "cursor"})
print(first, second)` },
  { id: "python-finally-return", title: ["finally 能否改写返回值", "Can finally override a return?"],
    task: ["对照清理时机和函数结果。", "Compare cleanup ordering with the final value returned to the caller."],
    topic: "python-context-manager-exit", view: "calls", language: "python", level: "高级",
    choices: [["正常清理", "Run cleanup"], ["清理时返回", "Return from the finalizer"]],
    source: replace => `def pull():
    try:
        return 4
    finally:
        print("cleanup")
        ${replace ? "return 9" : "ready = True"}

print("value", pull())` },
  { id: "python-key-hash-mutation", title: ["哈希键改值后的查找", "Lookup after mutating a hash key"],
    task: ["沿字典查找核对键的身份。", "Follow dictionary membership while the key object retains its identity."],
    topic: "hash-equality-contract", view: "references", language: "python", level: "高级",
    choices: [["更改键的哈希", "Change the key's hash"], ["保持键稳定", "Keep the key stable"]],
    source: stable => `class Key:
    def __init__(self):
        self.value = 1

    def __hash__(self):
        return self.value

key = Key()
mapping = {key: "saved"}
key.value = ${stable ? 1 : 5}
print(key in mapping)
print(next(iter(mapping)) is key)` },
  { id: "python-nonlocal-rebind", title: ["nonlocal 如何改写外层值", "Rebinding an enclosing name with nonlocal"],
    task: ["查看谁持有改写后的值。", "Inspect which frame owns the updated value."],
    topic: "python-aliasing", view: "calls", language: "python", level: "进阶",
    choices: [["新建局部名字", "Bind a local name"], ["改写外层名字", "Rebind the enclosing name"]],
    source: nonlocal => `def outer():
    count = 2

    def inner():
        ${nonlocal ? "nonlocal count\n        " : ""}count = 7
        return count

    observed = inner()
    return count, observed

print(outer())` },
  { id: "python-decorator-layer-order", title: ["装饰器的内外执行顺序", "Execution order of stacked decorators"],
    task: ["交换两层包装。读入栈顺序。", "Swap wrapper layers and compare the call stack order."],
    topic: "recursion-stack", view: "calls", language: "python", level: "高级",
    choices: [["A 包住 B", "A wraps B"], ["B 包住 A", "B wraps A"]],
    source: reverse => `def marker(name):
    def wrap(fn):
        def run():
            print(name, "enter")
            value = fn()
            print(name, "exit")
            return value
        return run
    return wrap

@marker("${reverse ? "B" : "A"}")
@marker("${reverse ? "A" : "B"}")
def body():
    return 3

print(body())` },
  { id: "python-super-diamond", title: ["菱形继承的 super 链", "Cooperative super in a diamond"],
    task: ["核对两条支线会合的位置。", "Check where two inheritance branches converge in the method resolution order."],
    topic: "virtual-dispatch-table-slot", view: "calls", language: "python", level: "高级",
    choices: [["Left 优先", "Left first"], ["Right 优先", "Right first"]],
    source: reverse => `class Base:
    def trace(self):
        return "Base"

class Left(Base):
    def trace(self):
        return "Left " + super().trace()

class Right(Base):
    def trace(self):
        return "Right " + super().trace()

class Child(${reverse ? "Right, Left" : "Left, Right"}):
    pass

print(Child().trace())` },
  { id: "python-dict-live-view", title: ["字典视图会跟着更新吗", "Live dictionary views versus snapshots"],
    task: ["加入新键后，检查旧视图。", "Add a key and inspect the earlier view versus a materialized snapshot."],
    topic: "python-aliasing", view: "references", language: "python", level: "进阶",
    choices: [["保留实时视图", "Keep the live view"], ["保存列表副本", "Take a list snapshot"]],
    source: copy => `counts = {"red": 2}
colors = ${copy ? "list(counts.keys())" : "counts.keys()"}
counts["green"] = 5
print(list(colors))
print(list(counts))` },
  { id: "python-exception-suppression", title: ["退出钩子能吞掉异常吗", "Exception suppression in a context manager"],
    task: ["切换钩子返回值。跟踪去向。", "Change the exit hook's result and trace the exception path."],
    topic: "python-context-manager-exit", view: "calls", language: "python", level: "高级",
    choices: [["异常继续传播", "Propagate the exception"], ["钩子处理异常", "Suppress the exception"]],
    source: suppress => `class Guard:
    def __enter__(self):
        return self

    def __exit__(self, kind, error, trace):
        print(kind.__name__)
        return ${suppress ? "True" : "False"}

try:
    with Guard():
        raise ValueError("sample")
    print("after with")
except ValueError:
    print("caught")` },
];

export const programDeepCases = [...originalDeepCases, ...programReuseCases];
