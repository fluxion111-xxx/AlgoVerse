export const readWindowRanks = (perSection: boolean) => `SELECT id, section, points,
  ROW_NUMBER() OVER (w ORDER BY points DESC, id)::integer AS row_number,
  RANK() OVER (w ORDER BY points DESC)::integer AS rank,
  DENSE_RANK() OVER (w ORDER BY points DESC)::integer AS dense_rank
FROM public.scores
WINDOW w AS (${perSection ? "PARTITION BY section" : ""})
ORDER BY ${perSection ? "section, " : ""}points DESC, id`;

export const nativeDatabaseCases = [
  { id:"sql-recursive-ancestry", space:"database", title:"递归 CTE 与祖先链", english:"Trace ancestry with a recursive CTE", description:"选择成员，逐层读取上级。改变起点，比较递推项何时停止。", englishDescription:"Select a member and follow each parent until PostgreSQL finds no next row.", runtime:"PGlite · PostgreSQL", sql:"WITH RECURSIVE chain(id,parent_id,depth) AS (SELECT id,parent_id,0 FROM members WHERE id=4 UNION ALL SELECT m.id,m.parent_id,c.depth+1 FROM members m JOIN chain c ON m.id=c.parent_id WHERE c.depth<30) SELECT * FROM chain ORDER BY depth", topicIds:["recursive-cte-anchor-step"], steps:["从成员 4 出发，核对每层的上级。","换到成员 3，比较深度。","从根节点查询，检查递推为何终止。"], stepsEn:["Trace member 4 through its parents.","Select member 3 and compare depths.","Start from the root and inspect the stopping condition."] },
  { id:"sql-foreign-key-integrity", space:"database", title:"外键约束与写入顺序", english:"Foreign keys and insertion order", description:"先插入没有父记录的成员，再创建父记录并重试。对照关系图与实际约束错误。", englishDescription:"Attempt an insert before its parent exists, create the parent and retry against the same foreign key.", runtime:"PGlite · PostgreSQL", sql:"SELECT t.id AS team, m.id AS member FROM teams t LEFT JOIN memberships m ON m.team_id=t.id ORDER BY t.id,m.id", topicIds:["foreign-key-integrity"], steps:["先为团队 7 添加成员 8，查看数据库错误。","创建团队 7，再次添加成员。","尝试删除团队 7，观察引用约束。"], stepsEn:["Try adding member 8 to missing team 7 and inspect the error.","Create team 7, then retry the member insert.","Attempt to remove team 7 while the member references it."] },
  { id:"sql-partial-index-predicate", space:"database", title:"部分索引与谓词匹配", english:"When a partial index can be used", description:"为未关闭的工单建立部分索引。对比带有和省略状态条件的查询计划。", englishDescription:"Index open tickets only, then compare real plans with and without the predicate.", runtime:"PGlite · PostgreSQL", sql:"EXPLAIN ANALYZE SELECT id FROM tickets WHERE tracking=400 AND status='open'", topicIds:["partial-index-predicate","query-selectivity"], steps:["先运行带状态条件的查询。","创建部分索引，并重新运行。","去掉状态条件，对照两份计划。"], stepsEn:["Inspect a plan before creating the index.","Create the partial index and run the conditional query again.","Remove the status condition and compare the scan nodes."] },
  { id: "sql-savepoint-recovery", space: "database", title: "保存点与局部回滚", english: "Recover part of a transaction",
    description: "分两次扣款，在中间设立保存点。观察部分回滚与整笔回滚的区别。", englishDescription: "Debit an account twice with a savepoint between the two changes. Compare partial rollback with a full rollback.",
    runtime: "PGlite · PostgreSQL", sql: "SELECT id, balance FROM public.accounts ORDER BY id", topicIds: ["sql-savepoint-partial-rollback", "transactions"],
    steps: ["开启事务，给账户 1 扣 10。", "设保存点，再给同一账户扣 10。", "回到保存点，读取余额并提交。对照原余额。"],
    stepsEn: ["Begin a transaction and debit account 1 by 10.", "Create a savepoint and debit the account again.", "Roll back to the savepoint, read the balance, then commit. Compare with the opening balance."] },
  { id: "sql-window-rank-peers", space: "database", title: "窗口排名与并列名次", english: "Ties and ranking in SQL windows",
    description: "观察同分记录的行号、名次与稠密名次。切换分区，核对排名何时从头计算。", englishDescription: "Compare row number, rank and dense rank for tied scores. Change the partition to see where rankings restart.",
    runtime: "PGlite · PostgreSQL", sql: readWindowRanks(true), topicIds: ["sql-row-number-rank-ties", "sql-window-partitions"],
    steps: ["比较 A 组两条同分记录。", "将第二条记录调至 89 分，重新观察名次。", "切换到整体排名，比较两组的首行。"],
    stepsEn: ["Compare the tied rows in section A.", "Set the second score to 89 and examine its new rank.", "Rank the whole class and compare the top row of each section."] },
] as const;
