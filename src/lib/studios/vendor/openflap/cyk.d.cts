type Rule = [left: string, arrow: string, right: string];
export type CykTree = {symbol: string;children: CykTree[]};
declare function parse(rules:Rule[],input:string):{
  accepted:boolean;
  table:string[][][];
  tree:CykTree|null;
};
declare function validate(rules:Rule[]): string | null;

export default { parse, validate };
