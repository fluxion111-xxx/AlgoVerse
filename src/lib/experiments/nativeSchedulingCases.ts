const space = "systems", view = "scheduling-inspect";
export const nativeSchedulingCases = [
  { id:"tlb-translation", space, view, runtime:"AlgoVerse · LRU translation cache",
    title:"TLB 地址转换", english:"Address translation with a TLB",
    description:"将地址拆成页号与偏移，比较缓存命中与查页表的实际路径。", englishDescription:"Split each address into page and offset. Compare cache hits to page-table lookups.",
    topicIds:["translation-cache","fault-trace-tlb-versus-major"], steps:["选中一次访存。","看页号、偏移和物理地址。","改变缓存容量，比较查表次数。"],
    stepsEn:["Select a memory access.","Follow its page, offset and physical address.","Change cache capacity and compare lookup counts."] },
  { id:"bounded-buffer", space, view, runtime:"AlgoVerse · Bounded FIFO model",
    title:"有界缓冲与阻塞唤醒", english:"Blocking and wake-up in a bounded buffer",
    description:"安排生产和消费请求，观察物品顺序、满槽阻塞与空槽等待。", englishDescription:"Schedule puts and takes. Inspect FIFO contents and pending requests when slots are full or empty.",
    topicIds:["bounded-buffer-two-semaphores","semaphore-counting-slots"], steps:["沿时间线观察队列。","将容量改为 1，看谁在等。","追加一次消费，检查被唤醒的请求。"],
    stepsEn:["Step along the request timeline.","Reduce capacity to one and find the waiting request.","Append a take and inspect which requests resume."] },
] as const;
