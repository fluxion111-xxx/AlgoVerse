const runtime = "Chalmers · Data Structure Visualizations";
const space = "structures";

export const nativeStructureCases = [
  {
    id: "linked-stack-head", space, runtime, path: "structures/index.html?algorithm=Stack.LinkedList&lesson=linked-stack-head",
    title: "链栈的头指针", english: "The head pointer of a linked stack",
    description: "从两个已连接的节点出发，观察栈顶和 next 如何随头插、弹出而变化。",
    englishDescription: "Push and pop linked nodes. Watch the top pointer and the link to the previous head.",
    topicIds: ["singly-linked-list", "stack-lifo"],
    steps: ["找出栈顶的 20 和后继 10。", "压入 30，观察新节点的连线。", "弹出 30，再弹空，核对栈顶。"],
    stepsEn: ["Find the top node 20 and its successor 10.", "Push 30 and follow the new link.", "Pop 30, then empty the stack and check the head."],
  },
  {
    id: "linked-queue-tail", space, runtime, path: "structures/index.html?algorithm=Queue.LinkedList&lesson=linked-queue-tail",
    title: "链队列的首尾指针", english: "Head and tail in a linked queue",
    description: "从队尾接入新节点，在队首取走节点。观察最后一个节点出队时的两根指针。",
    englishDescription: "Append at the tail and remove from the head. Follow both pointers when the last node leaves.",
    topicIds: ["singly-linked-list", "abstract-data-type"],
    steps: ["找出队首 10 和队尾 20。", "加入 30，观察旧队尾的 next。", "连续出队三次，核对两根空指针。"],
    stepsEn: ["Find 10 at the head and 20 at the tail.", "Enqueue 30 and inspect the old tail's link.", "Dequeue three times. Check both pointers."],
  },
  {
    id: "binary-heap-repair", space, runtime, path: "structures/index.html?algorithm=Heap.Binary&lesson=binary-heap-repair",
    title: "最小堆的上浮与下沉", english: "Sift up and down in a min-heap",
    description: "同时看数组和树，跟踪小键上浮，以及移除堆顶后的下沉。",
    englishDescription: "Follow the same keys in the array and the tree as insertion and removal restore heap order.",
    topicIds: ["binary-heap", "array-indexing"],
    steps: ["查看以 2 为根的堆。", "插入 1，逐步观察它与父节点交换。", "取出最小值，检查新的根和数组。"],
    stepsEn: ["Inspect the heap rooted at 2.", "Insert 1 and step through each swap with its parent.", "Remove the minimum and compare the new root with the array."],
  },
  {
    id: "hash-tombstone-chain", space, runtime, path: "structures/index.html?algorithm=Hash.OpenAdressing&lesson=hash-tombstone-chain",
    title: "开放寻址的删除标记", english: "Deletion markers in open addressing",
    description: "1 和 24 在 23 槽的表中冲突。删除前者，观察查找怎样越过删除标记。",
    englishDescription: "Keys 1 and 24 collide in 23 slots. Delete the first key and follow a lookup past the tombstone.",
    topicIds: ["open-addressing"],
    steps: ["查看相邻槽中的 1 和 24。", "删除 1，再查找 24。", "插入 47，观察删除槽是否复用。"],
    stepsEn: ["Locate 1 and 24 in adjacent slots.", "Delete 1, then find 24.", "Insert 47 and see which slot it occupies."],
  },
  {
    id: "kruskal-forest", space, runtime, path: "structures/index.html?algorithm=Graph.Kruskal&lesson=kruskal-forest",
    title: "Kruskal 选边与森林合并", english: "Kruskal's minimum spanning forest",
    description: "逐步取出最轻的候选边，比较端点所属集合，再决定是否加入森林。",
    englishDescription: "Inspect the candidate edges in weight order. Compare endpoint sets before joining two components.",
    topicIds: ["kruskal-cycle-rejection", "spanning-tree-cut"],
    steps: ["找出候选边中最轻的一条。", "运行 Kruskal，观察集合代表与选边。", "生成新图，比较最终连通分量。"],
    stepsEn: ["Identify a lowest-weight edge.", "Run Kruskal and compare the two component representatives.", "Generate another graph and compare its final components."],
  },
  {
    id: "ordered-search-comparison", space, runtime, path: "structures/index.html?algorithm=Search&lesson=ordered-search-comparison",
    title: "有序数组里的两种查找", english: "Linear and binary search in a sorted array",
    description: "用同一个目标比较两条搜索路径，观察比较次数与二分区间怎样变化。",
    englishDescription: "Search for the same key twice. Compare the number of comparisons and the shrinking binary interval.",
    topicIds: ["binary-search", "loop-invariants"],
    steps: ["记下数组末尾的值。", "先做顺序查找，记下比较次数。", "再做二分查找，比较路径和结果。"],
    stepsEn: ["Read the last value in the array.", "Run a linear search and note the comparison count.", "Run a binary search for the same value and compare both paths."],
  },
] as const;
