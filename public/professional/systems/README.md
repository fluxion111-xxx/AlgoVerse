# CPU Scheduler — Process Scheduling Simulator

An interactive, browser-based visualizer for the six CPU scheduling algorithms
covered in most Operating Systems courses. Enter processes, pick an
algorithm, and watch the Gantt chart build itself — with a scrubbable
timeline and a live "currently running" readout.

Built as a hands-on companion project while studying process scheduling
(IT2130 — Operating Systems).

## Live Demo

Open `index.html` directly in any modern browser — no build step, no server,
no dependencies. Pure HTML/CSS/JavaScript.

## Features

- **Six scheduling algorithms**, all implemented from scratch and verified
  against classic textbook examples (Silberschatz et al.):
  - **FCFS** — First-Come, First-Served
  - **SJF** — Shortest Job First (non-preemptive)
  - **SRTF** — Shortest Remaining Time First (preemptive)
  - **Round Robin** — with configurable time quantum
  - **Priority** — non-preemptive, lower number = higher priority
  - **Multilevel Queue** — a foreground Round Robin queue that always
    preempts a background FCFS queue (which resumes, not restarts, when it
    regains the CPU)

- **Editable process table** — add/remove processes, set arrival time,
  burst time, priority, and (for Multilevel Queue) which queue a process
  belongs to.

- **Interactive Gantt chart** — color-coded per process, hover for exact
  start/end/duration, horizontally scrollable for long schedules.

- **Playback controls** — play/pause/scrub through the timeline and watch a
  live readout of which process is executing at any given moment (like a
  program counter).

- **Full metrics table** — per-process completion time, turnaround time,
  waiting time, and response time, plus averages across all processes.

## Project Structure

```
cpu-scheduler-simulator/
├── index.html   # Everything — HTML, CSS, and JS in one file
└── README.md
```

Everything is in a single file by design: no build tools, no npm install,
just open it in a browser.

## Running

```bash
git clone https://github.com/<your-username>/cpu-scheduler-simulator.git
cd cpu-scheduler-simulator
open index.html   # or just double-click it / drag into a browser
```

## Correctness

Each algorithm was unit-tested against the classic scheduling examples from
Silberschatz, Galvin & Gagne's *Operating System Concepts* before being
wired into the UI:

- **SRTF example** (P1=8, P2=4, P3=9, P4=5 with staggered arrivals) →
  average waiting time = **6.5** ✓ matches the textbook exactly.
- **Round Robin example** (P1=24, P2=3, P3=3, quantum=4) →
  average waiting time = **5.67** ✓ matches the textbook exactly.

## How Each Algorithm Works (short version)

| Algorithm | Preemptive? | Selection Rule |
|---|---|---|
| FCFS | No | Whoever arrived first runs first, to completion |
| SJF | No | Shortest total burst time runs next, to completion |
| SRTF | Yes | Shortest *remaining* time always runs; can be interrupted by a shorter new arrival |
| Round Robin | Yes | Fixed time slice per process, round-robin order |
| Priority | No | Lowest priority number runs next, to completion |
| Multilevel Queue | Yes (between queues) | Foreground (Round Robin) always preempts background (FCFS); background resumes where it left off |

## Possible Future Improvements

- [ ] Preemptive priority scheduling variant
- [ ] Export Gantt chart as an image
- [ ] Gantt chart zoom controls for very long schedules
- [ ] Context-switch overhead simulation

## Author

Lakshan — built while studying Operating Systems (IT2130) at SLIIT.

## License

MIT License — free to use and modify.
