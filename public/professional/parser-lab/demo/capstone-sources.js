globalThis.capstoneSources = {
  "cap-empty-statement": {
    "mode": "ast",
    "source": "for(let i=0;i<3;i++);",
    "from": "i++);",
    "to": "i++){}",
    "before": "EmptyStatement",
    "after": "BlockStatement"
  },
  "cap-async-owner": {
    "mode": "ast",
    "source": "async function run(){return await read();}",
    "from": "await read()",
    "to": "read()",
    "before": "AwaitExpression",
    "after": "CallExpression"
  },
  "cap-exponent-assoc": {
    "mode": "ast",
    "source": "const n = 2 ** 3 ** 2;",
    "from": "2 ** 3 ** 2",
    "to": "(2 ** 3) ** 2",
    "before": "BinaryExpression",
    "after": "BinaryExpression"
  },
  "cap-method-shorthand": {
    "mode": "ast",
    "source": "const client={open(){return 1;}};",
    "from": "open(){",
    "to": "open:function(){",
    "before": "method",
    "after": "FunctionExpression"
  },
  "cap-complex-import": {
    "mode": "ast",
    "source": "import main from 'util';main();",
    "from": "main from",
    "to": "main, {parse as read} from",
    "before": "ImportDefaultSpecifier",
    "after": "ImportSpecifier"
  },
  "cap-nested-assign": {
    "mode": "ast",
    "source": "bucket[next()] += 4;",
    "from": "bucket[next()] += 4",
    "to": "bucket[next()] = bucket[next()]+4",
    "before": "AssignmentExpression",
    "after": "BinaryExpression"
  },
  "cap-for-no-test": {
    "mode": "ast",
    "source": "for(let x=0;x<4;x++){ emit(x); }",
    "from": ";x<4;",
    "to": ";;",
    "before": "BinaryExpression",
    "after": "ForStatement"
  },
  "cap-object-rest": {
    "mode": "ast",
    "source": "const data={item:4};",
    "from": "{item:4}",
    "to": "{...source,item:4}",
    "before": "ObjectExpression",
    "after": "error"
  },
  "cap-asi-throw": {
    "mode": "ast",
    "source": "function fail(){throw new Error('bad');}",
    "from": "throw new",
    "to": "throw\nnew",
    "before": "ThrowStatement",
    "after": "error"
  },
  "cap-unicode-binding": {
    "mode": "ast",
    "source": "let amount=4; use(amount);",
    "from": "let amount",
    "to": "let \\u0061mount",
    "before": "Identifier",
    "after": "Identifier"
  },
  "cap-directive": {
    "mode": "ast",
    "source": "function f(){'use strict'; ping(); return this;}",
    "from": "'use strict'; ping();",
    "to": "ping(); 'use strict';",
    "before": "directive",
    "after": "ExpressionStatement"
  },
  "cap-catch-pattern": {
    "mode": "ast",
    "source": "try { run(); } catch ({code}) { show(code); }",
    "from": "{code}",
    "to": "{code = 0}",
    "before": "CatchClause",
    "after": "AssignmentPattern"
  },
  "cap-switch-hoist": {
    "mode": "ast",
    "source": "function pick(){switch(read()){case 1:return a(); default:return b();}}",
    "from": "switch(read())",
    "to": "let value=read(); switch(value)",
    "before": "SwitchStatement",
    "after": "VariableDeclaration"
  },
  "cap-regex-divide": {
    "mode": "ast",
    "source": "const out = total / count;",
    "from": "total / count",
    "to": "/count/.test(total)",
    "before": "BinaryExpression",
    "after": "MemberExpression"
  },
  "cap-export-alias": {
    "mode": "ast",
    "source": "export { item } from 'asset';",
    "from": "{ item }",
    "to": "{ item as publicItem }",
    "before": "ExportSpecifier",
    "after": "publicItem"
  },
  "cap-namespace-export": {
    "mode": "ast",
    "source": "import * as metrics from 'data'; use(metrics);",
    "from": "* as metrics",
    "to": "{ sample as metrics }",
    "before": "ImportNamespaceSpecifier",
    "after": "ImportSpecifier"
  },
  "cap-assignment-value": {
    "mode": "ast",
    "source": "let read = next++;",
    "from": "next++",
    "to": "++next",
    "before": "prefix",
    "after": "prefix"
  },
  "cap-void-result": {
    "mode": "ast",
    "source": "const out = run();",
    "from": "run()",
    "to": "void run()",
    "before": "CallExpression",
    "after": "UnaryExpression"
  },
  "cap-default-class": {
    "mode": "ast",
    "source": "export default class { run(){return 4;} }",
    "from": "class {",
    "to": "class Runner {",
    "before": "ClassDeclaration",
    "after": "Runner"
  },
  "cap-throw-exit": {
    "mode": "flow",
    "source": "function f(x){ if(x) { log(1); } return 2; }",
    "from": "log(1);",
    "to": "throw Error('halt');",
    "before": "CallExpression",
    "after": "ThrowStatement"
  },
  "cap-sequence-for": {
    "mode": "ast",
    "source": "for(let i=0,j=4;i<j;i++){ emit(i,j); }",
    "from": "i++){",
    "to": "i++,j--){",
    "before": "ForStatement",
    "after": "SequenceExpression"
  },
  "cap-finally-override": {
    "mode": "ast",
    "source": "function work(){try{return 1;}finally{finish();}}",
    "from": "finish();",
    "to": "return 2;",
    "before": "TryStatement",
    "after": "ReturnStatement"
  },
  "cap-switch-default": {
    "mode": "ast",
    "source": "switch(code){case 1: on(); break; default: off();}",
    "from": "default:",
    "to": "case 0:",
    "before": "SwitchCase",
    "after": "SwitchCase"
  },
  "cap-rethrow-binding": {
    "mode": "ast",
    "source": "try { open(); } catch(err) { throw err; }",
    "from": "throw err;",
    "to": "throw new Error(err.message);",
    "before": "ThrowStatement",
    "after": "NewExpression"
  },
  "cap-strict-octal": {
    "mode": "ast",
    "source": "const value = 010;",
    "from": "const value",
    "to": "'use strict'; const value",
    "before": "Literal",
    "after": "error"
  },
  "cap-param-nesting": {
    "mode": "ast",
    "source": "function draw({point}) {return emit(point); }",
    "from": "{point}",
    "to": "{point:{x,y}}",
    "before": "ObjectPattern",
    "after": "ObjectPattern"
  },
  "cap-for-init": {
    "mode": "ast",
    "source": "for(let i=0;i<4;i++){ emit(i); }",
    "from": "for(let i=0;",
    "to": "let i;for(i=0;",
    "before": "VariableDeclaration",
    "after": "AssignmentExpression"
  }
};
