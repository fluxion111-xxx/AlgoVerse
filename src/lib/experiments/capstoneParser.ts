import type { NativeCase } from "./nativeCaseLibrary";

const sources = [
  ["empty-statement","空语句并非空循环体丢失","Empty loop bodies remain in the tree","把分号换为空块。查看循环体。","Replace a loop's trailing semicolon with an empty block and inspect its body.","分号本身也产生语句节点。","A standalone semicolon produces its own statement node."],
  ["async-owner","异步函数标记与等待节点","Async function flags and await nodes","去掉等待。对照函数标记。","Remove await and confirm that the enclosing function still has an async flag.","async 与内部等待互相独立。","The async declaration is separate from interior await sites."],
  ["exponent-assoc","指数运算向右结合","Exponentiation associates right","显式把左侧括起来。检查子树。","Force left grouping and inspect the nested operator position.","默认先结合右侧。","Default nesting starts on the right."],
  ["method-shorthand","方法简写与函数字段的标志","Concise method flags versus function fields","展开方法写法，看 Property 标志。","Expand a concise method to a function-valued property and check method metadata.","方法简写改变 method 标志。","Concise method syntax sets the method flag."],
  ["complex-import","默认和具名导入共存","Default and named bindings in one import","保留默认入口，追加具名入口。","Add a named import while preserving the default binding.","每个导入项单独记录。","Each imported binding has its own specifier."],
  ["nested-assign","复合赋值与计算型目标","Compound assignment preserves a single syntactic target","展开复合赋值。对照两次下标。","Expand a compound assignment and compare the resulting property subtrees.","展开形式出现第二次下标表达式。","An expanded assignment includes another computed member expression."],
  ["for-no-test","省略循环条件的语法槽","An omitted loop test stays null","移除 for 的判断。找 test。","Remove a for loop's test and find the empty slot in the tree.","缺失条件仍保留语法槽。","An absent test is represented by a null field."],
  ["object-rest","对象展开的版本边界","Object spread exposes a parser-version boundary","加入对象展开。记录解析结果。","Add object spread and record the diagnostic from this Esprima version.","语法支持随解析器版本变化。","Object spread may require a newer parser than the bundled version."],
  ["asi-throw","抛出语句的换行禁区","A line terminator after throw","在 throw 后换行。查看错误位置。","Insert a newline immediately after throw and inspect recovery.","throw 后禁止插入换行。","A throw operand must start on the same line.","ast"],
  ["unicode-binding","转义标识符与源字符位置","Escaped identifier versus decoded binding","换成转义写法。比较名字与跨度。","Compare the decoded name and source span after escaping.","名称相同，字符跨度改变。","Decoded names match while source offsets differ.","ast"],
  ["directive","指令序列的边界","Strict mode outside a directive prologue","把指令移进普通语句之后。","Move the strict directive after a real statement.","普通语句终止指令序列。","An ordinary statement ends the directive prologue.","ast"],
  ["catch-pattern","捕获模式与缺省值","Destructuring in an exception handler","给捕获字段加入默认值。","Add a fallback to a destructured catch field.","默认值属于捕获参数。","The fallback becomes part of the catch binding pattern.","ast"],
  ["switch-hoist","分支选择与辨别式求值","Hoisting a switch discriminant","把选择表达式拆成局部绑定。","Extract the switch discriminant into a local binding.","选择前先求辨别式。","The discriminant is the dedicated switch input.","ast"],
  ["regex-divide","斜杠的词法上下文","Slash as division or a regular expression","比较除法和正则的词法类型。","Contrast slash tokenization under operand and operator contexts.","词法类型依赖当前位置。","The slash token depends on its grammatical context.","ast"],
  ["export-alias","再导出与外部绑定名","Re-export aliases and external names","将公开名与内部名分离。","Separate the public alias from the originating export.","再导出记录源模块和别名。","The node records the source module and both names.","ast"],
  ["namespace-export","模块命名空间与命名绑定","Namespace imports versus named imports","换导入形式。定位本地绑定。","Compare namespace and named import specifiers.","两种导入节点不同。","The two forms use distinct ESTree specifiers.","ast"],
  ["assignment-value","更新表达式的前后缀","Prefix and postfix update position","交换 ++ 的位置。检查 prefix。","Move ++ and inspect the prefix flag.","更新节点记录前缀位置。","An update node records whether it is prefix.","ast"],
  ["void-result","丢弃返回值的显式运算","Explicitly discarding a computed value","加入 void。追踪调用父节点。","Add void and locate the call's new parent.","void 包住调用结果。","void becomes the unary parent of the call.","ast"],
  ["default-class","匿名类的导出边界","Anonymous class default exports","给匿名导出类加内部名字。","Name a default-exported class and inspect its id field.","导出节点仍包住类。","The export node still wraps the class declaration.","ast"],
  ["throw-exit","显式异常的控制流出口","Explicit throw as a terminal edge","加入抛出。看后续节点何时断开。","Insert a throw and inspect reachable trailing statements.","显式抛出截断普通路径。","An explicit throw terminates the normal continuation.","flow"],
  ["sequence-for","for 迭代中的并列更新","Paired induction variables in a for update","加入第二个迭代变量。","Add a second update to a loop's induction step.","逗号节点位于更新槽。","The SequenceExpression occupies the update slot.","ast"],
  ["finally-override","finally 中的返回遮蔽","A finalizer overrides an earlier return","添加清理返回。定位两个出口。","Add a finalizer return and locate both syntactic exits.","执行规则由运行时决定。","AST exposes both returns; execution determines precedence.","ast"],
  ["switch-default","默认分支的空测试","A default case has no test expression","把 default 改作有条件分支。","Replace default with an explicit matching case.","默认项的 test 为空。","The default case alone has a null test field.","ast"],
  ["rethrow-binding","重新抛出与包装异常","Rethrow versus wrapping at the syntax level","在捕获处添加包装。","Wrap a caught exception before raising it.","抛出参数增加构造节点。","The throw argument gains a construction node.","ast"],
  ["strict-octal","严格模式拒绝旧式八进制","Strict mode rejects legacy octal","开启严格模式。观察错误。","Enable strict mode and locate the legacy octal error.","旧式写法触发解析错误。","The legacy literal triggers a parse error in strict mode.","ast"],
  ["param-nesting","参数模式中的形状分解","Nested destructuring in parameter positions","把点对象拆为嵌套模式。","Destructure one parameter into a nested shape.","拆分节点属于形参。","The nested pattern remains inside the parameter list.","ast"],
  ["for-init","循环初始化的作用域槽","Declaration versus assignment in loop initialization","把声明上提，再检查 init。","Hoist the declaration and inspect the init slot.","声明和赋值是不同节点。","The initializer changes between declaration and expression nodes.","ast"],
] as const;

export const capstoneParser: NativeCase[] = sources.map(([key, title, english, task, taskEn, rule, ruleEn]) => ({
  id: "parser-cap-" + key, space: "compiler", title, english, level: "高级",
  description: task, englishDescription: taskEn, topicIds: ["context-free-grammar"],
  path: "parser-lab/demo/index.html?lesson=cap-" + key, runtime: "Monaco · Esprima",
  steps: [task, "先预测改动，再定位节点。", rule],
  stepsEn: [taskEn, "Predict the structural change before editing the source.", ruleEn],
}));
