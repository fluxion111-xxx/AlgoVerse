"""Collect real CPython line events and bounded snapshots."""
import json
import sys
import traceback
from pathlib import Path


class TraceLimit(BaseException):
    pass


path = Path(sys.argv[1])
filename = str(path)
steps = []
budget = 1_250_000
collections = (list, tuple, dict, set, frozenset, bytearray, bytes)


def value_label(value):
    kind = type(value)
    if kind is str:
        return repr(value[:72])[:160]
    if kind in (int, float, complex, bool, type(None)):
        if kind is int and value.bit_length() > 240:
            return f'int ({value.bit_length()} bits)'
        return repr(value)
    return f'{kind.__name__[:32]} ({len(value)})' if kind in collections else kind.__name__[:48]


def variable(name, value):
    kind = type(value)
    data = {'name': name[:40], 'type': kind.__name__[:32], 'value': value_label(value)}
    if kind in collections:
        data['address'] = f'0x{id(value):x}'
        if kind in (list, tuple):
            data['items'] = [value_label(item) for item in value[:8]]
        elif kind is dict:
            from itertools import islice
            data['items'] = [value_label(key) + ': ' + value_label(item) for key, item in islice(value.items(), 8)]
    return data


def trace(frame, event, _arg):
    global budget
    if frame.f_code.co_filename != filename:
        return None
    if event != 'line':
        return trace
    if len(steps) >= 180:
        raise TraceLimit()
    frames = []
    current = frame
    while current and current.f_code.co_filename == filename and len(frames) < 10:
        from itertools import islice
        values = (variable(name, value) for name, value in current.f_locals.items() if not name.startswith('__'))
        frames.append({'name': current.f_code.co_name, 'line': current.f_lineno, 'variables': list(islice(values, 10))})
        current = current.f_back
    row = {'line': frame.f_lineno, 'frames': frames}
    budget -= len(json.dumps(row))
    if budget < 0:
        raise TraceLimit()
    steps.append(row)
    return trace


state, code = 'ok', 0
try:
    module = compile(path.read_text(encoding='utf-8'), filename, 'exec')
    sys.settrace(trace)
    exec(module, {'__name__': '__main__', '__file__': filename})
except TraceLimit:
    state, code = 'limit', None
except SystemExit as error:
    code = error.code if isinstance(error.code, int) else 1 if error.code else 0
    state = 'ok' if code == 0 else 'runtime-error'
except BaseException:
    state, code = 'runtime-error', 1
    sys.settrace(None)
    kind, error, stack = sys.exc_info()
    traceback.print_exception(kind, error, stack.tb_next if stack else None, limit=8)
finally:
    sys.settrace(None)
    Path('/tmp/work/trace.json').write_text(json.dumps({'state': state, 'exitCode': code, 'steps': steps}), encoding='utf-8')
