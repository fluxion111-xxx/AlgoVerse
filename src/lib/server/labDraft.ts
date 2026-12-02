import "server-only";
import { tokenizer } from "acorn";
import { containsPossibleAIKey } from "@/lib/aiSettings";
import type { StudioTask } from "@/lib/labTasks/types";
import { parseNetlist } from "@/lib/labTasks/netlist";
import { parseTrainingSource, validateProgramSource } from "@/lib/labTasks/studioInputs";
import { parseSyntax } from "@/lib/studios/syntax";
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
        parseNetlist(value);
        const data = JSON.parse(value);
        if (Object.keys(data).sort().join() !== "nodes,wires" ||
            !data.nodes.every((node: object) => Object.keys(node).sort().join() === "id,type,x,y")) return null;
        break;
      }
      case "programming": validateProgramSource(value); break;
      case "learning": parseTrainingSource(value); break;
      case "compiler": {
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
      const { samples, trainCount, predictAt } = parseTrainingSource(source);
      return JSON.stringify([samples, trainCount, predictAt]);
    }
    case "circuits": {
      const net = parseNetlist(source);
      return JSON.stringify([net.nodes.map(n => [n.id, n.type]).sort(), net.wires.map(w => w.join(":")).sort()]);
    }
    default: return JSON.stringify(Array.from(tokenizer(source, { ecmaVersion: 2022 }),
      token => source.slice(token.start, token.end)));
  }
}
