import "server-only";
import { tokenizer } from "acorn";
import { containsPossibleAIKey } from "@/lib/aiSettings";
import type { StudioTask } from "@/lib/labTasks/types";
import { parseNetlist } from "@/lib/labTasks/netlist";
import { parseTrainingSource, validateProgramSource } from "@/lib/labTasks/studioInputs";
import { parseSyntax } from "@/lib/studios/syntax";
import { parseCykInput } from "@/lib/studios/cyk";
import { parseXorInput } from "@/lib/studios/xor";
import { validateStudioSql } from "../../../public/lab-runtime/sql-studio.mjs";

import {readCamera} from "../labTasks/graphics";
import {parseGitActions} from "../labTasks/gitInput";
import {simulateEvents} from "../studios/events";

// For generated queries, limit SQL to known-valid statement shapes and bounded literals.
// The editor itself accepts the larger classroom SQL vocabulary.
const proposedQueries: Record<string, RegExp> = {
  "postgres-query-plan": /^SELECT ID FROM ORDERS WHERE BUCKET BETWEEN \d{1,4} AND \d{1,4}$/,
  "sql-group-workshop": /^SELECT STATUS , COUNT \( \* \) AS N , SUM \( AMOUNT \) AS TOTAL FROM ORDERS WHERE AMOUNT (?:>|>=|<|<=|=) \d{1,4} GROUP BY STATUS HAVING COUNT \( \* \) (?:>|>=|<|<=|=) \d{1,5} ORDER BY TOTAL (?:DESC|ASC)$/,
  "sql-join-workshop": /^SELECT C \. ID , COUNT \( O \. ID \) AS N FROM CUSTOMERS C (?:LEFT |INNER )?JOIN ORDERS O ON C \. ID = O \. CUSTOMER_ID GROUP BY C \. ID ORDER BY N , C \. ID LIMIT \d{1,3}$/,
  "sql-null-workshop": /^SELECT COUNT \( (?:\*|DISCOUNT) \) AS N FROM ORDERS WHERE DISCOUNT (?:IS (?:NOT )?NULL|= (?:NULL|\d{1,3}))$/,
};

export function validatedLabSource(task: StudioTask, value: unknown, proposal = false) {
  if (typeof value !== "string" || !value.trim() || value.length > 2048 || containsPossibleAIKey(value) ||
      /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:Bearer\s+\S{12,}|github_pat_[\w]{16,}|gh[pousr]_[\w]{16,}|AKIA[A-Z0-9]{16})/iu.test(value)) return null;
  try {
    switch (task.space) {
      case "database": {
        const { sql } = validateStudioSql(value);
        if (proposal && !proposedQueries[task.id]?.test(sql.toUpperCase())) return null;
        break;
      }
      case "circuits": {
        const net = parseNetlist(value);
        const data = JSON.parse(value);
        if (Object.keys(data).sort().join() !== "nodes,wires" ||
            !data.nodes.every((node: object) => Object.keys(node).sort().join() === "id,type,x,y")) return null;
        if (proposal && task.id === "digital-full-adder") {
          const inputs = net.nodes.filter(node => node.type === "Input").map(node => node.id).sort();
          const outputs = net.nodes.filter(node => node.type === "Output").map(node => node.id).sort();
          if (inputs.join(",") !== "a,b,cin" || outputs.join(",") !== "carry,sum") return null;
        }
        break;
      }
      case "programming": validateProgramSource(value); break;
      case "learning":
        if (task.id === "train-xor-activation") parseXorInput(value);
        else parseTrainingSource(value);
        break;
      case "compiler": {
        if (task.id === "syntax-cyk-membership") {
          parseCykInput(value);
          break;
        }
        const { nodes } = parseSyntax(value);
        if (proposal && nodes.some(node => !syntaxDraftNodes.has(node.kind))) return null;
        break;
      }
      case "graphics": if(proposal)return null;readCamera(value);break;
      case "git": if(proposal)return null;parseGitActions(value);break;
      case "events": if(proposal)return null;simulateEvents(JSON.parse(value));break;
      default: return null;
    }
    return value.trim();
  } catch {
    return null;
  }
}

const syntaxDraftNodes = new Set(["Program", "VariableDeclaration", "VariableDeclarator", "Identifier", "Literal",
  "BinaryExpression", "LogicalExpression", "UnaryExpression", "ParenthesizedExpression", "ExpressionStatement",
  "AssignmentExpression", "IfStatement", "BlockStatement", "ConditionalExpression", "EmptyStatement"]);

// Equipment layout and source formatting do not change the experiment under test.
export function comparableLabInput(task: StudioTask, source: string) {
  switch (task.space) {
    case "database": return JSON.stringify(validateStudioSql(source));
    case "learning": {
      if (task.id === "train-xor-activation") return JSON.stringify(parseXorInput(source));
      const { samples, trainCount, predictAt } = parseTrainingSource(source);
      return JSON.stringify([samples, trainCount, predictAt]);
    }
    case "compiler":
      if (task.id === "syntax-cyk-membership") {
        const { input, rules } = parseCykInput(source);
        const productions = rules.map(([left, , right]) => left + "→" + (right || "λ"));
        return JSON.stringify([input, rules[0][0], [...new Set(productions)].sort()]);
      }
      return comparableCode(source);
    case "circuits": {
      const net = parseNetlist(source);
      return JSON.stringify([net.nodes.map(n => [n.id, n.type]).sort(), net.wires.map(w => w.join(":")).sort()]);
    }
    default: return comparableCode(source);
  }
}

function comparableCode(source: string) {
  return JSON.stringify(Array.from(tokenizer(source, { ecmaVersion: 2022 }), token => source.slice(token.start, token.end)));
}
