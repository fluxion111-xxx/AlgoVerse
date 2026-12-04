"""Accept one local program, drop privileges, then let Docker replace the sandbox."""
import os
import socket
import subprocess
import time
from pathlib import Path

started = time.monotonic()
address = Path("/run/compiler") / (socket.gethostname() + ".sock")
address.unlink(missing_ok=True)
with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as listener:
    listener.bind(str(address))
    # The web service runs in group 1000. Learner processes only have group 65532.
    os.chmod(address, 0o660)
    listener.listen(1)
    connection, _ = listener.accept()
address.unlink()
os.setgroups([])
os.setgid(65532)
os.setuid(65532)

with connection:
    connection.settimeout(3)
    connection.sendall(b"!")
    data = bytearray()
    while len(data) <= 64000:
        chunk = connection.recv(8192)
        if not chunk:
            break
        data.extend(chunk)
    if 0 < len(data) <= 64000:
        command = ["/usr/bin/timeout", "--kill-after=1s", "9s", "/usr/bin/python3", "-I", "/opt/lab/runner.py"]
        try:
            task = subprocess.run(command, input=data, capture_output=True, timeout=11, check=False)
            if task.returncode == 0 and len(task.stdout) <= 2100000:
                connection.sendall(task.stdout)
            elif task.returncode in (124, 137):
                connection.sendall(b'{"state":"limit","engine":"","steps":[],"stdout":"","stderr":"","diagnostics":"","elapsedMs":9000}')
        except (OSError, subprocess.TimeoutExpired):
            pass
# Docker resets its restart backoff after 10 seconds of uptime. Every following
# job starts with a new PID namespace and empty tmpfs, including after crashes.
time.sleep(max(0, 10.2 - (time.monotonic() - started)))
