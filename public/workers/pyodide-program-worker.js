// Sandboxed browser CPython (Pyodide WebAssembly) worker for AlgoVerse ProgramWorkbench.
// Reuses the shipped Pyodide runtime in /professional/notebook-lab/static/pyodide/.

let pyodidePromise = null;

async function getPyodide() {
  if (!pyodidePromise) {
    const base = new URL("/professional/notebook-lab/static/pyodide/", self.location.origin).href;
    const modUrl = new URL("pyodide.mjs", base).href;
    pyodidePromise = import(modUrl).then(({ loadPyodide }) =>
      loadPyodide({ indexURL: base })
    );
  }
  return pyodidePromise;
}

const RUNNER_PY = `
import io
import json
import sys
import traceback
from itertools import islice

class _TraceLimit(BaseException):
    pass

def _run_algoverse(mode, source, stdin_text):
    filename = "program.py"
    stdout_buf = io.StringIO()
    stderr_buf = io.StringIO()
    stdin_buf = io.StringIO(stdin_text or "")
    old_stdin, old_stdout, old_stderr = sys.stdin, sys.stdout, sys.stderr
    sys.stdin, sys.stdout, sys.stderr = stdin_buf, stdout_buf, stderr_buf

    steps = []
    budget = 1_250_000
    collections = (list, tuple, dict, set, frozenset, bytearray, bytes)

    def value_label(value):
        kind = type(value)
        if kind is str:
            return repr(value[:72])[:160]
        if kind in (int, float, complex, bool, type(None)):
            if kind is int and value.bit_length() > 240:
                return f"int ({value.bit_length()} bits)"
            return repr(value)
        return f"{kind.__name__[:32]} ({len(value)})" if kind in collections else kind.__name__[:48]

    def variable(name, value):
        kind = type(value)
        data = {"name": name[:40], "type": kind.__name__[:32], "value": value_label(value)}
        if kind in collections:
            data["address"] = f"0x{id(value):x}"
            if kind in (list, tuple):
                data["items"] = [value_label(item) for item in value[:8]]
            elif kind is dict:
                data["items"] = [value_label(k) + ": " + value_label(v) for k, v in islice(value.items(), 8)]
        return data

    def trace(frame, event, _arg):
        nonlocal budget
        if frame.f_code.co_filename != filename:
            return None
        if event != "line":
            return trace
        if len(steps) >= 180:
            raise _TraceLimit()
        frames = []
        current = frame
        while current and current.f_code.co_filename == filename and len(frames) < 10:
            values = (variable(n, v) for n, v in current.f_locals.items() if not n.startswith("__"))
            frames.append({
                "name": current.f_code.co_name,
                "line": current.f_lineno,
                "variables": list(islice(values, 10)),
            })
            current = current.f_back
        row = {"line": frame.f_lineno, "frames": frames}
        budget -= len(json.dumps(row))
        if budget < 0:
            raise _TraceLimit()
        steps.append(row)
        return trace

    state = "ok"
    exit_code = 0
    diagnostics = ""
    try:
        try:
            compiled = compile(source, filename, "exec")
        except SyntaxError:
            state = "compile-error"
            exit_code = 1
            diagnostics = traceback.format_exc(limit=4)
            compiled = None

        if compiled is not None and mode != "compile":
            env = {"__name__": "__main__", "__file__": filename}
            try:
                if mode == "debug":
                    sys.settrace(trace)
                exec(compiled, env)
            except _TraceLimit:
                state = "limit"
                exit_code = None
            except SystemExit as err:
                exit_code = err.code if isinstance(err.code, int) else (1 if err.code else 0)
                state = "ok" if exit_code == 0 else "runtime-error"
            except BaseException:
                state = "runtime-error"
                exit_code = 1
                sys.settrace(None)
                kind, err, tb = sys.exc_info()
                traceback.print_exception(kind, err, tb.tb_next if tb else None, limit=8, file=stderr_buf)
            finally:
                sys.settrace(None)
    finally:
        sys.settrace(None)
        sys.stdin, sys.stdout, sys.stderr = old_stdin, old_stdout, old_stderr

    ver = f"{sys.version_info.major}.{sys.version_info.minor}"
    return json.dumps({
        "state": state,
        "engine": f"CPython {ver} (WebAssembly)",
        "steps": steps,
        "stdout": stdout_buf.getvalue()[:8192],
        "stderr": stderr_buf.getvalue()[:4096],
        "diagnostics": diagnostics[:6000],
        "exitCode": exit_code,
    })
`;

let helperLoaded = false;

self.onmessage = async (event) => {
  const { id, mode, source, stdin } = event.data || {};
  const t0 = performance.now();
  try {
    const pyodide = await getPyodide();
    if (!helperLoaded) {
      pyodide.runPython(RUNNER_PY);
      helperLoaded = true;
    }
    const runner = pyodide.globals.get("_run_algoverse");
    const execStart = performance.now();
    const raw = runner(mode, source, stdin);
    const parsed = JSON.parse(raw);
    parsed.elapsedMs = Math.max(1, Math.round(performance.now() - execStart));
    self.postMessage({ id, ok: true, result: parsed, bootMs: Math.round(execStart - t0) });
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
