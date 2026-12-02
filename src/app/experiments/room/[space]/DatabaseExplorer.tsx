"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { DataGrid, SelectColumn, type Column } from "react-data-grid";
import { WorkbenchIcon } from "@/components/experiments/WorkbenchIcon";
import "react-data-grid/lib/styles.css";
import { columnTypes, databaseName } from "../../../../../public/lab-runtime/database-operations.mjs";
import type { DatabaseCopy } from "./databaseCopy";

export type TableName = {schema: string; name: string};
export type DatabaseRequest = <T>(kind: string, sql?: string, input?: unknown) => Promise<T>;
type Field = {name: string; type: string; nullable: boolean; defaultValue: string | null; identity: string; generated: string; primaryOrder: number};
type Index = {name: string; definition: string; protected: boolean};
export type TablePage = {columns: Field[]; indexes: Index[]; rows: unknown[][]; hasNext: boolean};
type GridRow = {key: number; [field: string]: number | string | null};
const show = (value: unknown): string | null => value == null ? null : typeof value === "object" ? JSON.stringify(value) : String(value);

export function CreateTable({ copy, submit, close }: {copy: DatabaseCopy; submit: (input: unknown) => Promise<void>; close: () => void}) {
  const [name, setName] = useState("");
  const [columns, setColumns] = useState([{name: "", type: "text"}]);
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  async function create(event: FormEvent) {
    event.preventDefault();
    setWorking(true);
    try { await submit({table: name.trim(), columns, rows: []}); close(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : copy.applyError); }
    finally { setWorking(false); }
  }
  return <form className="db-form" onSubmit={create}>
    <h3>{copy.newTable}</h3>
    <label>{copy.name}<input required aria-label={copy.name} value={name} onChange={(e) => setName(e.target.value)} autoFocus /></label>
    <p>{copy.oneIdentity}</p>
    {columns.map((column, index) => <div className="db-form-columns" key={index}>
      <input required aria-label={`${copy.columnName} ${index + 1}`} placeholder={copy.columnName} value={column.name} onChange={(e) => setColumns(columns.map((item, i) => i === index ? {...item, name: e.target.value} : item))} />
      <select aria-label={`${copy.fieldType} ${index + 1}`} value={column.type} onChange={(e) => setColumns(columns.map((item, i) => i === index ? {...item, type: e.target.value} : item))}>
        {columnTypes.map((type) => <option key={type}>{type}</option>)}
      </select>
      {columns.length > 1 && <button type="button" className="db-icon" aria-label={`${copy.drop} ${index + 1}`} title={`${copy.drop} ${index + 1}`} onClick={() => setColumns(columns.filter((_, i) => i !== index))}><WorkbenchIcon icon="x" width={16} /></button>}
    </div>)}
    {error && <p role="alert">{error}</p>}
    <div className="db-actions">
      <button type="button" disabled={columns.length >= 12} onClick={() => setColumns([...columns, {name: "", type: "text"}])}>{copy.addColumn}</button>
      <button type="submit" disabled={working || !databaseName(name.trim())}>{copy.create}</button>
      <button type="button" onClick={close}>{copy.cancel}</button>
    </div>
  </form>;
}

export function DatabaseExplorer({ table, view, request, serial, copy, disabled, onInspect }: {
  table: TableName; view: "data" | "schema" | "indexes"; request: DatabaseRequest; serial: number; copy: DatabaseCopy; disabled: boolean;
  onInspect?: (table: TableName, page: TablePage) => void;
}) {
  const [offset, setOffset] = useState(0);
  const [snapshot, setSnapshot] = useState<TablePage>();
  const [edited, setEdited] = useState<GridRow[]>();
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [dialog, setDialog] = useState<"insert" | "index" | "delete" | Index>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true;
    setSnapshot(undefined);
    setEdited(undefined);
    setSelected(new Set());
    setError("");
    request<TablePage>("table", "", { ...table, offset }).then((result) => { if (active) { setSnapshot(result); onInspect?.(table, result); } }, (reason) => { if (active) setError(reason.message); });
    return () => { active = false; };
  }, [table, offset, request, serial, reload, onInspect]);
  const gridRows = useMemo(() => snapshot?.rows.map((row, index) => Object.fromEntries([["key", index], ...row.slice(1).map((value, column) => [`f${column}`, show(value)])]) as GridRow) ?? [], [snapshot]);
  const hasKey = snapshot?.columns.some(({ primaryOrder }) => primaryOrder > 0);
  const mutable = Boolean(hasKey && !waiting && !disabled);
  const gridColumns: Column<GridRow>[] = snapshot ? [
    ...(hasKey ? [SelectColumn as Column<GridRow>] : []),
    ...snapshot.columns.map((field, index): Column<GridRow> => ({
      key: `f${index}`, name: field.name, resizable: true, width: "minmax(100px, 1fr)",
      renderCell: ({ row, column }) => row[column.key] == null ? <span className="db-null">NULL</span> : String(row[column.key]),
      ...(mutable && !field.primaryOrder && !field.identity && !field.generated ? { renderEditCell: ({ row, column, onRowChange, onClose }) => <div className="db-cell-editor">
        <input aria-label={field.name} autoFocus value={row[column.key] ?? ""} onChange={(event) => onRowChange({ ...row, [column.key]: event.target.value })} />
        {field.nullable && <button type="button" title={copy.nullValue} aria-label={copy.nullValue} onMouseDown={(e) => e.preventDefault()} onClick={() => { onRowChange({...row, [column.key]: null}, true); onClose(true); }}>∅</button>}
      </div> } : {}),
    })),
  ] : [];
  function identity(index: number) {
    const { columns, rows } = snapshot!;
    const raw = rows[index];
    const pk = columns.map(({ primaryOrder }, i) => ({ primaryOrder, i })).filter(({ primaryOrder }) => primaryOrder > 0).sort((a,b) => a.primaryOrder - b.primaryOrder);
    return { key: pk.map(({ i }) => raw[i + 1]), version: raw[0] };
  }
  const updates = edited?.flatMap((row, index) => {
    const values = Object.fromEntries(snapshot!.columns.flatMap(({ name }, col) => row[`f${col}`] === gridRows[index][`f${col}`] ? [] : [[name, row[`f${col}`]]]));
    return Object.keys(values).length ? [{ ...identity(index), values }] : [];
  }) ?? [];
  async function change(input: object) {
    setError(""); setNotice(false); setWaiting(true);
    try {
      await request("change", "", {...table, ...input});
      setDialog(undefined); setNotice(true); setReload((n) => n + 1);
    } catch (reason) { setError(reason instanceof Error ? reason.message : copy.applyError); }
    finally { setWaiting(false); }
  }
  if (!snapshot) return <p role={error ? "alert" : "status"}>{error || copy.loading}</p>;
  return <section className="db-table-view">
    <div className="db-table-heading"><h3><code>{table.schema}.{table.name}</code></h3><small>{snapshot.columns.length} {copy.schema.toLowerCase()}</small></div>
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{copy.executed}</p>}
    {view === "schema" && <div className="db-table-scroll"><table><thead><tr>
      {[copy.name, copy.fieldType, copy.nullable, copy.defaultValue, copy.primary].map((name) => <th key={name}>{name}</th>)}
    </tr></thead><tbody>{snapshot.columns.map((field) => <tr key={field.name}><td>{field.name}</td><td>{field.type}</td><td>{field.nullable ? copy.yes : copy.no}</td><td>{field.defaultValue ?? (field.identity ? "IDENTITY" : "—")}</td><td>{field.primaryOrder ? copy.yes : "—"}</td></tr>)}</tbody></table></div>}
    {view === "indexes" && <>
      <div className="db-actions"><button className="db-primary" type="button" data-guide-control="new-index" disabled={waiting || disabled} onClick={() => setDialog("index")}>{copy.newIndex}</button></div>
      {dialog === "index" && <form className="db-form" data-guide-control="index-form" onSubmit={event => { event.preventDefault(); const data = new FormData(event.currentTarget); void change({action:"create-index", index: data.get("index"), columns: data.getAll("column")}); }}>
        <label>{copy.indexName}<input required name="index" autoFocus /></label>
        <fieldset><legend>{copy.indexColumns}</legend>{snapshot.columns.map(({name}) => <label key={name}><input type="checkbox" name="column" value={name} />{name}</label>)}</fieldset>
        <div className="db-actions"><button disabled={waiting}>{copy.create}</button><button type="button" onClick={() => setDialog(undefined)}>{copy.cancel}</button></div>
      </form>}
      <div className="db-table-scroll"><table><thead><tr><th>{copy.name}</th><th>{copy.definition}</th><th /></tr></thead><tbody>
        {snapshot.indexes.map((index) => <tr key={index.name}><td>{index.name}</td><td><code>{index.definition}</code></td><td>{index.protected ? copy.protected : <button type="button" disabled={waiting || disabled} onClick={() => setDialog(index)}>{copy.drop}</button>}</td></tr>)}
      </tbody></table></div>
      {typeof dialog === "object" && <div className="db-actions"><span>{copy.dropIndex} <code>{dialog.name}</code></span><button disabled={waiting} onClick={() => void change({action:"drop-index", index:dialog.name})}>{copy.drop}</button><button onClick={() => setDialog(undefined)}>{copy.closeDrop}</button></div>}
    </>}
    {view === "data" && <>
      <p>{hasKey ? copy.updateHint : copy.readonly}</p>
      <div className="db-actions">
        <button type="button" disabled={waiting || disabled || Boolean(updates.length)} onClick={() => setDialog("insert")}>{copy.insert}</button>
        <button className="db-primary" type="button" disabled={!mutable || !updates.length} onClick={() => void change({action:"update", rows:updates})}>{copy.save}{updates.length > 0 ? ` (${updates.length})` : ""}</button>
        {updates.length > 0 && <button type="button" onClick={() => setEdited(undefined)}>{copy.discard}</button>}
        {selected.size > 0 && <button type="button" disabled={!mutable || Boolean(updates.length)} onClick={() => setDialog("delete")}>{copy.remove}</button>}
      </div>
      {dialog === "insert" && <form className="db-form" onSubmit={event => {
        event.preventDefault(); const values = Array.from(new FormData(event.currentTarget)).filter(([, value]) => value !== "");
        void change({action:"insert", values:Object.fromEntries(values)});
      }}><p>{copy.unset}</p>{snapshot.columns.filter((field) => !field.generated && !field.identity).map((field) => <label key={field.name}>{field.name}<input name={field.name} placeholder={field.type} /></label>)}
        <div className="db-actions"><button disabled={waiting}>{copy.insert}</button><button type="button" onClick={() => setDialog(undefined)}>{copy.cancel}</button></div>
      </form>}
      {dialog === "delete" && <div className="db-actions"><span>{copy.confirmRemove}</span><button disabled={waiting} onClick={() => void change({action:"delete", rows:Array.from(selected, identity)})}>{copy.drop}</button><button onClick={() => setDialog(undefined)}>{copy.closeDrop}</button></div>}
      {gridRows.length ? <DataGrid aria-label={`${table.name} ${copy.data}`} className="rdg-dark db-data-grid" columns={gridColumns} rows={edited ?? gridRows} getRowKey={(row) => row.key} rowHeight={31} headerRowHeight={34} selectedRows={selected} onSelectedRowsChange={setSelected} onRowsChange={setEdited} /> : <p>{copy.noRows}</p>}
      <div className="db-actions db-pagination">
        <span>{copy.page} {offset / 100 + 1} · {copy.rowLimit}</span>
        <button className="db-icon" type="button" title={copy.prev} aria-label={copy.prev} disabled={!offset || Boolean(updates.length)} onClick={() => setOffset(offset - 100)}><WorkbenchIcon icon="chevron-left" width={16} /></button>
        <button className="db-icon" type="button" title={copy.next} aria-label={copy.next} disabled={!snapshot.hasNext || Boolean(updates.length)} onClick={() => setOffset(offset + 100)}><WorkbenchIcon icon="chevron-right" width={16} /></button>
      </div>
    </>}
  </section>;
}
