"""Sample the inferior at GDB source-line stops."""
import gdb
import json
from pathlib import Path


WORK = Path('/tmp/work')
SOURCE = {'program.c', 'program.cpp'}
steps = []
exit_code = None
signal = None
budget = 1_250_000


def local_variables(frame):
    block = frame.block()
    found = {}
    while block and not block.is_global and not block.is_static and len(found) < 10:
        for symbol in block:
            name = symbol.name
            if not name or name in found or not (symbol.is_variable or symbol.is_argument):
                continue
            try:
                value = frame.read_var(symbol)
                data = {'name': name[:40], 'type': str(value.type)[:56], 'value': str(value)[:160]}
                if value.address is not None:
                    data['address'] = hex(int(value.address))
                if value.type.strip_typedefs().code in (gdb.TYPE_CODE_PTR, gdb.TYPE_CODE_REF):
                    data['target'] = hex(int(value) if value.type.code == gdb.TYPE_CODE_PTR else int(value.referenced_value().address))
                found[name] = data
            except (gdb.error, ValueError, OverflowError):
                continue
            if len(found) >= 10:
                break
        block = block.superblock
    return list(found.values())


def collect():
    frames = []
    frame = gdb.newest_frame()
    while frame and len(frames) < 10:
        sal = frame.find_sal()
        if sal.symtab and Path(sal.symtab.filename).name in SOURCE and sal.line > 0:
            frames.append({'name': (frame.name() or '?')[:56], 'line': sal.line, 'variables': local_variables(frame)})
        frame = frame.older()
    if frames:
        return {'line': frames[0]['line'], 'frames': frames}


def on_exit(event):
    global exit_code
    exit_code = getattr(event, 'exit_code', -1)


def on_stop(event):
    global signal
    if isinstance(event, gdb.SignalEvent):
        signal = event.stop_signal


gdb.events.exited.connect(on_exit)
gdb.events.stop.connect(on_stop)
for setting in ('confirm off', 'pagination off', 'disable-randomization off', 'print elements 8', 'step-mode off'):
    gdb.execute('set ' + setting, to_string=True)
gdb.execute('skip -gfile /usr/include/**', to_string=True)
gdb.execute('start < /tmp/work/input > /tmp/work/stdout 2> /tmp/work/stderr', to_string=True)
for _ in range(180):
    if exit_code is not None or signal:
        break
    row = collect()
    if row and (not steps or row != steps[-1]):
        budget -= len(json.dumps(row))
        if budget < 0:
            break
        steps.append(row)
    gdb.execute('step', to_string=True)
state = 'runtime-error' if signal or exit_code not in (0, None) else 'ok' if exit_code == 0 else 'limit'
if signal:
    with (WORK / 'stderr').open('a', encoding='utf-8') as output:
        output.write('\n' + signal + '\n')
(WORK / 'trace.json').write_text(json.dumps({'state': state, 'exitCode': exit_code, 'steps': steps}), encoding='utf-8')
