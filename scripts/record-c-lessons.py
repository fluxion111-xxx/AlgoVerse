"""Build the fixed classroom C examples and export measured GDB traces.

Run with the project's local GCC and GDB. Never pass user programs to this tool.
"""
import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / '.algoverse-dev' / 'c-lesson-traces'
OUT = ROOT / 'public' / 'professional' / 'execution-lab' / 'lessons'
RECURSION = '''int total(int n) {
    if (n == 0) return 0;
    int rest = total(n - 1);
    return n + rest;
}

int main(void) {
    int result = total(INPUT);
    return result;
}
'''
SOURCES = {
    'recursion': RECURSION,
    'loop': '''int main(void) {
    int limit = INPUT;
    int total = 0;
    for (int i = 1; i <= limit; ++i) {
        total += i;
    }
    return total;
}
''',
    'memory': '''int transfer(int n, int *target) {
    if (n == 0) return *target;
    *target += n;
    return transfer(n - 1, target);
}

int main(void) {
    int sum = 0;
    int *alias = &sum;
    int result = transfer(INPUT, alias);
    return result;
}
''',
}

CAPTURE = r'''
import gdb, json

def variables(frame):
    values = {}
    block = frame.block()
    while block is not None and not block.is_global and not block.is_static:
        for symbol in block:
            if not (symbol.is_argument or symbol.is_variable) or symbol.name in values:
                continue
            try:
                val = frame.read_var(symbol)
                address = int(str(val.address).split()[0], 16)
                typ = val.type.strip_typedefs()
                pointer = typ.code == gdb.TYPE_CODE_PTR
                number = int(str(val).split()[0], 16 if pointer else 10)
                datum = hex(number).rstrip('L') if pointer else number
                size = int(typ.sizeof)
                values[symbol.name] = ['C_DATA', hex(address).rstrip('L'),
                    'pointer' if pointer else str(typ), datum,
                    {'bytes': size, 'hex': ('%0*X' % (size * 2, number % (1 << (size * 8))))}]
            except (gdb.error, TypeError, ValueError):
                continue
        if block.function:
            break
        block = block.superblock
    return values

def capture():
    frame = gdb.newest_frame()
    frames = []
    while frame and frame.name() in ('main', 'total', 'transfer'):
        depth = len(frames)
        addr = str(frame.read_register('rbp'))
        values = variables(frame)
        frames.append({'frame_id': addr, 'unique_hash': 'frame_' + addr, 'func_name': frame.name(),
            'is_highlighted': depth == 0, 'is_parent': False, 'is_zombie': False,
            'parent_frame_id_list': [], 'line': frame.find_sal().line,
            'ordered_varnames': sorted(values), 'encoded_locals': values})
        frame = frame.older()
    if not frames:
        return None
    return {'event': 'step_line', 'func_name': frames[0]['func_name'], 'globals': {}, 'heap': {},
        'line': frames[0]['line'], 'ordered_globals': [], 'stack_to_render': list(reversed(frames)), 'stdout': ''}

gdb.execute('start', to_string=True)
trace = []
for i in range(120):
    item = capture()
    if not item:
        break
    trace.append(item)
    if item['func_name'] == 'main' and item['line'] == int(open('stop-line.txt').read()):
        break
    gdb.execute('step', to_string=True)
with open('trace.json', 'w') as out:
    json.dump(trace, out)
'''

if __name__ == '__main__':
    WORK.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    (WORK / 'capture.py').write_text(CAPTURE, encoding='utf-8')
    (WORK / 'trace.gdb').write_text('set pagination off\nfile sample.exe\nsource capture.py\n', encoding='utf-8')
    for lesson, template in SOURCES.items():
        for argument in (3, 5):
            code = template.replace('INPUT', str(argument))
            (WORK / 'sample.c').write_text(code, encoding='utf-8')
            stop_line = next(i for i, line in enumerate(code.splitlines(), 1) if line in ('    return result;', '    return total;'))
            (WORK / 'stop-line.txt').write_text(str(stop_line), encoding='ascii')
            subprocess.run(['gcc', '-g', '-O0', 'sample.c', '-o', 'sample.exe'], cwd=WORK, check=True, timeout=15)
            subprocess.run(['gdb', '-q', '-nx', '--batch', '-x', 'trace.gdb'], cwd=WORK, check=True, timeout=20)
            trace = json.loads((WORK / 'trace.json').read_text())
            assert len(trace) > 3 and trace[-1]['line'] == stop_line, (lesson, argument)
            final = trace[-1]['stack_to_render'][-1]['encoded_locals']
            assert (final.get('result') or final['total'])[3] == argument * (argument + 1) // 2
            (OUT / f'{lesson}-{argument}.json').write_text(json.dumps({'code': code, 'trace': trace}), encoding='utf-8')
