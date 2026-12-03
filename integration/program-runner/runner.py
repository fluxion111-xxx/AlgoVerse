import json
import os
import resource
import stat
import subprocess
import sys
import time
from pathlib import Path


WORK = Path('/tmp/work')
STDOUT, STDERR = WORK / 'stdout', WORK / 'stderr'
TRACE = WORK / 'trace.json'
LANGUAGES = {'python': ('program.py', None), 'c': ('program.c', 'clang-14'), 'cpp': ('program.cpp', 'clang++-14')}


def read(path, size):
    try:
        fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    except OSError:
        return ''
    with os.fdopen(fd, 'rb') as file:
        if not stat.S_ISREG(os.fstat(fd).st_mode):
            return ''
        return file.read(size).decode('utf-8', errors='replace')


def invoke(args, stdout, stderr=None, timeout=5):
    with (WORK / 'input').open('rb') as stdin, stdout.open('wb') as output:
        if stderr is None:
            return subprocess.run(args, cwd=WORK, stdin=stdin, stdout=output, stderr=subprocess.STDOUT, timeout=timeout).returncode
        with stderr.open('wb') as error:
            return subprocess.run(args, cwd=WORK, stdin=stdin, stdout=output, stderr=error, timeout=timeout).returncode


def main(request):
    language = request['language']
    mode = request['mode']
    source, stdin = request['source'], request.get('stdin', '')
    if mode not in ('compile', 'run', 'debug') or not isinstance(source, str) or not source.strip() or len(source) > 8192 or not isinstance(stdin, str) or len(stdin) > 2048:
        raise ValueError('Invalid program request')
    filename, compiler = LANGUAGES[language]
    WORK.mkdir(mode=0o700)
    file = WORK / filename
    file.write_text(source, encoding='utf-8')
    (WORK / 'input').write_text(stdin, encoding='utf-8')
    compile_log = WORK / 'compiler'
    result = {'state': 'ok', 'engine': 'Clang 14 / GDB' if compiler else 'CPython 3.11', 'steps': [], 'stdout': '', 'stderr': '', 'diagnostics': ''}
    try:
        if compiler:
            standard = '-std=c++17' if language == 'cpp' else '-std=c17'
            status = invoke([compiler, standard, '-g', '-O0', '-Wall', '-Wextra', '-fno-color-diagnostics', filename, '-o', 'program'], compile_log, timeout=4)
            result['diagnostics'] = read(compile_log, 6000)
            if status:
                return {**result, 'state': 'compile-error', 'exitCode': status}
        else:
            try:
                compile(source, filename, 'exec')
            except SyntaxError as error:
                import traceback
                return {**result, 'state': 'compile-error', 'diagnostics': ''.join(traceback.format_exception_only(error)).strip()}
        if mode == 'compile':
            return result
        if mode == 'run':
            args = [str(WORK / 'program')] if compiler else ['/usr/bin/python3', '-I', '-u', str(file)]
            status = invoke(args, STDOUT, STDERR, timeout=4)
            result.update(state='ok' if status == 0 else 'limit' if status in (-9, -24, -25) else 'runtime-error', exitCode=status)
        elif compiler:
            log = WORK / 'debugger'
            invoke(['gdb', '-nx', '-nh', '-batch', '-iex', 'set auto-load off', '-iex', 'maintenance set worker-threads 1', '-ex', 'set debuginfod enabled off',
                             '-ex', 'source /opt/lab/debug-native.py', str(WORK / 'program')], log, timeout=6)
            if not TRACE.exists():
                return {**result, 'state': 'runner-error', 'diagnostics': read(log, 6000), 'stderr': read(STDERR, 4096)}
        else:
            status = invoke(['/usr/bin/python3', '-I', '-u', '/opt/lab/debug-python.py', str(file)], STDOUT, STDERR, timeout=5)
            if not TRACE.exists():
                result.update(state='runtime-error', exitCode=status)
        if mode == 'debug' and TRACE.exists():
            measured = json.loads(read(TRACE, 1_800_000))
            result.update({key: measured[key] for key in ('state', 'steps', 'exitCode')})
    except subprocess.TimeoutExpired:
        result.update(state='limit', diagnostics=read(compile_log, 6000))
    result.update(stdout=read(STDOUT, 8192), stderr=read(STDERR, 4096))
    return result


if __name__ == '__main__':
    started = time.monotonic()
    # Per-process file limits keep output from filling the tmpfs before the wall timer fires.
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    resource.setrlimit(resource.RLIMIT_FSIZE, (2_000_000, 2_000_000))
    try:
        request = json.loads(sys.stdin.buffer.read(65_537))
        result = main(request)
    except (ValueError, KeyError, OSError, TypeError):
        result = {'state': 'runner-error', 'engine': '', 'steps': [], 'stdout': '', 'stderr': '', 'diagnostics': ''}
    result['elapsedMs'] = round((time.monotonic() - started) * 1000)
    print(json.dumps(result, ensure_ascii=True, separators=(',', ':')))
