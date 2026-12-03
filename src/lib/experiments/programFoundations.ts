import type { ProgramLanguage } from "./programRunner";
import type { CaseLevel } from "./caseLevels";
import { programDeepCases } from "./programDeepCases";

type Copy = readonly [string, string];
export type TraceView = "values" | "flow" | "cells" | "calls" | "references";
export type Foundation = {
  id: string;
  title: Copy;
  task: Copy;
  observation?: Copy;
  topic: string;
  view: TraceView;
  language: ProgramLanguage;
  level: CaseLevel;
  choices: readonly [Copy, Copy];
  source: (alternate: boolean, readInput?: boolean) => string;
  inquiryInputs?: readonly [string, string];
};

import { secondRoundPrograms } from "./secondRoundPrograms";
import { finalPrograms } from "./finalPrograms";
import { capstonePrograms } from "./capstonePrograms";

export const programFoundations: Foundation[] = [
  ...finalPrograms,
  ...capstonePrograms,
  ...secondRoundPrograms,
  ...programDeepCases,
  { id: "cpp-swap-bindings", title: ["交换两个变量", "Swap two variables"], topic: "cpp-copy-move",
    task: ["先保存旧值。观察值参数与引用的区别。", "Save the original value. Compare local copies with references."],
    view: "values", language: "cpp", level: "入门", choices: [["交换引用", "Swap by reference"], ["交换副本", "Swap copies"]],
    source: copies => `#include <cstdio>
void swap_values(int${copies ? "" : "&"} left, int${copies ? "" : "&"} right) {
    int saved = left;
    left = right;
    right = saved;
}
int main() {
    int apples = 3;
    int pears = 8;
    swap_values(apples, pears);
    std::printf("%d %d\\n", apples, pears);
    return 0;
}
` },
  { id: "python-three-way-branch", title: ["多分支只选一条路", "Choose one of three branches"], topic: "branch-coverage",
    task: ["改温度。看通过哪条分支。", "Change the temperature and check which branch runs."],
    view: "flow", language: "python", level: "入门", choices: [["设为 18 度", "Set temperature to 18"], ["设为 32 度", "Set temperature to 32"]],
    source: warm => `temperature = ${warm ? 32 : 18}
if temperature < 15:
    mode = "heat"
elif temperature <= 25:
    mode = "hold"
else:
    mode = "cool"
print(mode)
` },
  { id: "python-array-sum", title: ["逐格读取与累加", "Read and sum array cells"], topic: "array-indexing",
    task: ["逐步访问每一格。比较总和。", "Visit every cell and compare the total."],
    view: "cells", language: "python", level: "入门", choices: [["保留第 2 格", "Keep the second cell"], ["把第 2 格改成 9", "Set the second cell to 9"]],
    source: other => `numbers = [4, ${other ? 9 : 2}, 7, 1]
total = 0
for index in range(len(numbers)):
    current = numbers[index]
    total += current
print(total)
` },
  { id: "python-nested-loop-grid", title: ["双重循环遍历方格", "Visit cells with nested loops"], topic: "loop-half-open-range",
    task: ["看列下标何时归零。再改变列数。", "Watch the column reset, then change the number of columns."],
    view: "cells", language: "python", level: "基础", choices: [["每行 3 格", "Three columns"], ["每行 4 格", "Four columns"]],
    source: wider => `top = [0, 0, 0${wider ? ", 0" : ""}]
bottom = [0, 0, 0${wider ? ", 0" : ""}]
grid = [top, bottom]
for row in range(len(grid)):
    for col in range(len(grid[row])):
        grid[row][col] = (row + 1) * (col + 1)
print(grid)
` },
  { id: "python-factorial-return", title: ["递归阶乘如何返回", "Follow factorial returns"], topic: "runtime-factorial-return-stack-trace",
    task: ["找到递归终点。看每层如何乘回去。", "Find the base case and follow the product back up the stack."],
    view: "calls", language: "python", level: "基础", choices: [["求 4 的阶乘", "Factorial of 4"], ["求 0 的阶乘", "Factorial of 0"]],
    inquiryInputs: ["4", "0"],
    source: (zero, readInput) => `def factorial(n):
    if n == 0:
        return 1
    partial = factorial(n - 1)
    product = n * partial
    return product

${readInput ? `depth = int(input())
if 0 <= depth <= 10:
    print(factorial(depth))
else:
    print("Enter a depth from 0 to 10.")` : `answer = factorial(${zero ? 0 : 4})\nprint(answer)`}
` },
  { id: "c-array-pointer", title: ["指针移动到哪一格", "Which cell does the pointer target?"], topic: "c-array-decay-length",
    task: ["改指针偏移。比较目标格和读取值。", "Change the pointer offset and compare the target cell and read value."],
    view: "cells", language: "c", level: "进阶", choices: [["向后 1 格", "Advance one cell"], ["向后 3 格", "Advance three cells"]],
    inquiryInputs: ["1", "3"],
    source: (farther, readInput) => `#include <stdio.h>
int main(void) {
    int numbers[] = {7, 11, 23, 37};
    ${readInput ? `int index;
    if (scanf("%d", &index) != 1 || index < 0 || index > 3) {
        puts("Enter an index from 0 to 3.");
        return 1;
    }` : `int index = ${farther ? 3 : 1};`}
    int *cursor = numbers + index;
    int value = *cursor;
    printf("%d\\n", value);
    return 0;
}
` },
  { id: "c-values-arithmetic", title: ["变量赋值与整数运算", "Assignment and integer arithmetic"], topic: "c-integer-division",
    task: ["改除数，跟踪商与余数如何写入变量。", "Change the divisor and track which values are written."],
    view: "values", language: "c", level: "入门", choices: [["除以 4", "Divide by 4"], ["除以 6", "Divide by 6"]],
    source: other => `#include <stdio.h>
int main(void) {
    int total = 19;
    int size = ${other ? 6 : 4};
    int quotient = total / size;
    int remainder = total % size;
    total = quotient * size + remainder;
    printf("%d %d\\n", quotient, remainder);
    return 0;
}
` },
  { id: "python-branch-threshold", title: ["条件判断走哪条路", "Which branch runs?"], topic: "branch-coverage",
    task: ["把分数调到边界两侧，比较实际走过的行。", "Test both sides of the cutoff and compare the lines visited."],
    view: "flow", language: "python", level: "入门", choices: [["正好达标", "At the cutoff"], ["差一分", "One below"]],
    source: other => `score = ${other ? 59 : 60}
if score >= 60:
    decision = "pass"
else:
    decision = "retry"
print(decision)
` },
  { id: "code-loop-invariant", title: ["追踪循环累加", "Trace a running total"], topic: "loop-invariants",
    task: ["逐步对照下标、累加值和退出位置。", "Compare the index, running total and exit line."],
    view: "flow", language: "python", level: "入门", choices: [["三次循环", "Three iterations"], ["五次循环", "Five iterations"]],
    source: other => `total = 0
for index in range(${other ? 5 : 3}):
    total += index + 1
print(total)
` },
  { id: "python-loop-control", title: ["循环的跳过与提前退出", "Skip or leave a loop"], topic: "loop-invariants",
    task: ["观察 continue 回到循环头，break 跳出循环。", "Observe continue returning to the loop and break exiting it."],
    view: "flow", language: "python", level: "基础", choices: [["在 4 停", "Stop at 4"], ["在 6 停", "Stop at 6"]],
    source: other => `index = 0
total = 0
while index < 8:
    index += 1
    if index == 2:
        continue
    if index == ${other ? 6 : 4}:
        break
    total += index
print(total)
` },
  { id: "python-row-cells", title: ["用下标修改一行一列", "Indexing rows and columns"], topic: "array-indexing",
    task: ["先找一维行，再观察二维列表中哪一格变化。", "Locate a row and watch which cell changes in the nested list."],
    view: "cells", language: "python", level: "入门", choices: [["改第一行", "Change first row"], ["改第二行", "Change second row"]],
    source: other => `top = [2, 4, 6]
bottom = [1, 3, 5]
grid = [top, bottom]
row = ${other ? 1 : 0}
col = 1
grid[row][col] = 9
print(grid)
` },
  { id: "c-value-parameter", title: ["实参与形参各存一份", "Passing a value to a function"], topic: "c-pass-by-value",
    task: ["对照调用前后同名变量的位置和值。", "Compare values with the same name in caller and callee."],
    view: "calls", language: "c", level: "基础", choices: [["实参 3", "Argument 3"], ["实参 8", "Argument 8"]],
    source: other => `#include <stdio.h>
int add_two(int score) {
    score += 2;
    return score;
}
int main(void) {
    int score = ${other ? 8 : 3};
    int result = add_two(score);
    printf("%d %d\\n", score, result);
    return 0;
}
` },
  { id: "code-recursive-stack", title: ["展开递归调用", "Unfold recursion"], topic: "recursion-stack",
    task: ["观察递归下探，以及每层从调用返回的时刻。", "Follow each recursive call and its return to the caller."],
    view: "calls", language: "python", level: "基础", choices: [["深度 3", "Depth 3"], ["深度 5", "Depth 5"]],
    source: other => `def total(n):
    if n == 0:
        return 0
    tail = total(n - 1)
    return n + tail
answer = total(${other ? 5 : 3})
print(answer)
` },
  { id: "python-branch-backtrack", title: ["回溯时撤销选择", "Undoing a choice in backtracking"], topic: "backtracking-pruning",
    task: ["追踪 append 和 pop，观察兄弟分支看到的列表。", "Follow append and pop to see the path each sibling receives."],
    view: "calls", language: "python", level: "进阶", choices: [["保留所有分支", "Keep every branch"], ["禁止连续两个 1", "No adjacent ones"]],
    source: other => `def visit(path):
    if len(path) == 2:
        print(path)
        return
    for choice in [0, 1]:
${other ? "        if path and path[-1] == choice == 1:\n            continue\n" : ""}        path.append(choice)
        visit(path)
        path.pop()
visit([])
` },
  { id: "memory-visualization", title: ["递归传指针与共享变量", "Pointers across recursive calls"], topic: "c-pointer-lifetime",
    task: ["比较多层调用里指针指向的同一个地址。", "Compare the pointer target across successive stack frames."],
    view: "references", language: "c", level: "进阶", choices: [["递归两层", "Two recursive steps"], ["递归四层", "Four recursive steps"]],
    source: other => `#include <stdio.h>
void add(int *score, int count) {
    if (count == 0) return;
    *score += count;
    add(score, count - 1);
}
int main(void) {
    int score = 0;
    add(&score, ${other ? 4 : 2});
    printf("%d\\n", score);
    return 0;
}
` },
  { id: "c-stack-heap", title: ["栈上的指针与堆上的值", "A stack pointer and a heap value"], topic: "c-allocation-ownership",
    task: ["比较局部值地址和动态分配的地址，跟踪释放。", "Compare local and allocated addresses, then follow the release."],
    view: "references", language: "c", level: "进阶", choices: [["初值 7", "Start at 7"], ["初值 12", "Start at 12"]],
    source: other => `#include <stdio.h>
#include <stdlib.h>
int main(void) {
    int local = ${other ? 12 : 7};
    int *heap = malloc(sizeof *heap);
    if (!heap) return 1;
    int *alias = heap;
    *alias = local + 1;
    printf("%d\\n", *heap);
    free(heap);
    heap = NULL;
    alias = NULL;
    return 0;
}
` },
  { id: "cpp-copy-constructor", title: ["拷贝构造与引用别名", "Copy construction versus aliasing"], topic: "cpp-copy-move",
    task: ["改第二个变量，检查原对象是否跟着改变。", "Change the second binding and check whether the original changes."],
    view: "references", language: "cpp", level: "进阶", choices: [["构造副本", "Copy the object"], ["绑定引用", "Bind a reference"]],
    inquiryInputs: ["3", "3"],
    source: (other, readInput) => `#include <cstdio>
struct Counter {
    int value;
    explicit Counter(int value) : value(value) {}
    Counter(const Counter& from) : value(from.value) {
        std::puts("copy");
    }
};
int main() {
    ${readInput ? `int start;
    if (std::scanf("%d", &start) != 1 || start < -1000 || start > 1000) {
        std::puts("Enter a value from -1000 to 1000.");
        return 1;
    }
    Counter original(start);` : 'Counter original(3);'}
    Counter${other ? "&" : ""} second = original;
    second.value += 5;
    std::printf("%d %d\\n", original.value, second.value);
    return 0;
}
` },
];

export function programFoundation(id?: string) {
  return programFoundations.find(item => item.id === id);
}
