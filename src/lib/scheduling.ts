export type AlgorithmId =
  | "fcfs"
  | "sjf"
  | "srjf"
  | "priority"
  | "priority-preemptive"
  | "rr";

export type PriorityRank = "smaller-wins" | "larger-wins";

export type ProcessInput = {
  id: string;
  arrival: number;
  burst: number;
  priority: number;
};

export type GanttSegment = {
  id: string | null;
  start: number;
  end: number;
};

export type StatRow = {
  id: string;
  arrival: number;
  burst: number;
  priority: number;
  completion: number | null;
  waiting: number | null;
  response: number | null;
  turnaround: number | null;
};

export type HighlightBadge = {
  tone: "arrival" | "compare" | "preempt" | "dispatch";
  text: string;
};

export type Scene = {
  at: number;
  cpu: string | null;
  cpuRemaining: number | null;
  ready: string[];
  finished: string[];
  emoji: { id: string; mood: "happy" | "jealous" } | null;
  highlight: HighlightBadge | null;
  arrivedIds: string[];
  returningId: string | null;
  caption: string;
  gantt: GanttSegment[];
  rows: StatRow[];
};

export type Schedule = {
  scenes: Scene[];
  rows: StatRow[];
  gantt: GanttSegment[];
  avgWaiting: number;
  avgTurnaround: number;
  avgResponse: number;
};

type SimProcess = ProcessInput & {
  remaining: number;
  firstStart: number | null;
  completion: number | null;
  index: number;
};

export const ALGORITHM_INFO: {
  id: AlgorithmId;
  label: string;
  blurb: string;
}[] = [
  {
    id: "fcfs",
    label: "FCFS",
    blurb: "The first process to arrive runs until it finishes. The ready queue is a line.",
  },
  {
    id: "sjf",
    label: "SJF",
    blurb: "When the CPU is free, pick the ready process with the shortest burst. It is not preempted.",
  },
  {
    id: "srjf",
    label: "SRJF",
    blurb: "Shortest remaining job first (SRTF). A process with less burst time left takes the CPU.",
  },
  {
    id: "priority",
    label: "Priority",
    blurb: "When the CPU is free, pick the ready process with the best priority. It is not preempted.",
  },
  {
    id: "priority-preemptive",
    label: "Priority (preemptive)",
    blurb: "If a process with better priority arrives, it takes the CPU immediately.",
  },
  {
    id: "rr",
    label: "Round Robin",
    blurb: "Each process runs for at most one time quantum, then goes to the back of the ready queue.",
  },
];

function compareArrival(a: SimProcess, b: SimProcess) {
  return a.arrival - b.arrival || a.index - b.index;
}

export function simulate(
  input: ProcessInput[],
  algorithm: AlgorithmId,
  options: { quantum: number; priorityRank: PriorityRank },
): Schedule {
  if (input.length === 0) {
    throw new Error("Add at least one process.");
  }

  const seen = new Set<string>();
  for (const process of input) {
    if (!process.id.trim()) throw new Error("Every process needs a name.");
    if (seen.has(process.id)) throw new Error(`${process.id} is listed twice.`);
    seen.add(process.id);
    if (!Number.isInteger(process.arrival) || process.arrival < 0) {
      throw new Error(`${process.id} needs a whole-number arrival time of 0 or more.`);
    }
    if (!Number.isInteger(process.burst) || process.burst < 1) {
      throw new Error(`${process.id} needs a burst time of at least 1.`);
    }
    if (!Number.isInteger(process.priority)) {
      throw new Error(`${process.id} needs a whole-number priority.`);
    }
  }

  if (algorithm === "rr" && (!Number.isInteger(options.quantum) || options.quantum < 1)) {
    throw new Error("Time quantum must be a whole number of at least 1.");
  }

  const processes: SimProcess[] = input.map((process, index) => ({
    ...process,
    remaining: process.burst,
    firstStart: null,
    completion: null,
    index,
  }));

  const priorityBetter = (a: SimProcess, b: SimProcess) =>
    options.priorityRank === "larger-wins" ? a.priority > b.priority : a.priority < b.priority;

  const compareReady = (a: SimProcess, b: SimProcess) => {
    if (algorithm === "sjf") return a.burst - b.burst || compareArrival(a, b);
    if (algorithm === "srjf") return a.remaining - b.remaining || compareArrival(a, b);
    if (algorithm === "priority" || algorithm === "priority-preemptive") {
      const rank =
        options.priorityRank === "larger-wins" ? b.priority - a.priority : a.priority - b.priority;
      return rank || compareArrival(a, b);
    }
    return a.index - b.index;
  };

  const ready: SimProcess[] = [];
  const admitted = new Set<string>();
  const gantt: GanttSegment[] = [];
  const scenes: Scene[] = [];
  let running: SimProcess | null = null;
  let time = 0;
  let sliceUsed = 0;
  let guard = 0;

  const cloneGantt = () => gantt.map((segment) => ({ ...segment }));

  const extendGantt = (id: string | null, start: number, end: number) => {
    if (end <= start) return;
    const last = gantt[gantt.length - 1];
    if (last && last.id === id && last.end === start) last.end = end;
    else gantt.push({ id, start, end });
  };

  const snapshot = (): StatRow[] =>
    processes.map((process) => ({
      id: process.id,
      arrival: process.arrival,
      burst: process.burst,
      priority: process.priority,
      completion: process.completion,
      turnaround: process.completion === null ? null : process.completion - process.arrival,
      waiting:
        process.completion === null ? null : process.completion - process.arrival - process.burst,
      response: process.firstStart === null ? null : process.firstStart - process.arrival,
    }));

  const finishedIds = () =>
    processes.filter((process) => process.completion !== null).map((process) => process.id);

  const readyIds = () => {
    const line =
      algorithm === "fcfs" || algorithm === "rr" ? ready : [...ready].sort(compareReady);
    return line.map((process) => process.id);
  };

  const pushScene = (
    scene: Omit<Scene, "rows" | "finished" | "gantt" | "highlight" | "arrivedIds" | "returningId"> & {
      gantt?: GanttSegment[];
      highlight?: HighlightBadge | null;
      arrivedIds?: string[];
      returningId?: string | null;
    },
  ) => {
    scenes.push({
      ...scene,
      highlight: scene.highlight ?? null,
      arrivedIds: scene.arrivedIds ?? [],
      returningId: scene.returningId ?? null,
      gantt: scene.gantt ?? cloneGantt(),
      finished: finishedIds(),
      rows: snapshot(),
    });
  };

  const admit = (at: number) => {
    const arriving = processes.filter(
      (process) => process.arrival === at && !admitted.has(process.id),
    );
    for (const process of arriving) {
      admitted.add(process.id);
      ready.push(process);
    }
    return arriving;
  };

  const takeNext = () => {
    if (ready.length === 0) return null;
    if (algorithm === "fcfs" || algorithm === "rr") return ready.shift() ?? null;
    ready.sort(compareReady);
    return ready.shift() ?? null;
  };

  while (processes.some((process) => process.completion === null)) {
    if (++guard > 20000) {
      throw new Error("This schedule is too long to animate. Use smaller burst times.");
    }

    const arriving = admit(time);

    if (!running && ready.length === 0) {
      const next = processes
        .filter((process) => process.completion === null && !admitted.has(process.id))
        .sort(compareArrival)[0];
      if (!next) break;
      const tickStart = time;
      time += 1;
      extendGantt(null, tickStart, time);
      pushScene({
        at: time,
        cpu: null,
        cpuRemaining: null,
        ready: [],
        emoji: null,
        caption: `The CPU is idle from ${tickStart} to ${time}. Nobody is in the ready queue.`,
      });
      continue;
    }

    if (running && arriving.length > 0) {
      const arrivalSummary = arriving
        .map((process) => {
          if (algorithm === "sjf" || algorithm === "srjf") {
            return `${process.id} (burst ${process.burst})`;
          }
          if (algorithm === "priority" || algorithm === "priority-preemptive") {
            return `${process.id} (priority ${process.priority})`;
          }
          return process.id;
        })
        .join(", ");
      pushScene({
        at: time,
        cpu: running.id,
        cpuRemaining: running.remaining,
        ready: readyIds(),
        emoji: null,
        arrivedIds: arriving.map((process) => process.id),
        highlight: {
          tone: "arrival",
          text: `${arrivalSummary} arrived in the ready queue`,
        },
        caption: `${arrivalSummary} arrived at time ${time} while ${running.id} is on the CPU (${running.remaining} left).`,
      });
    }

    let jealous: { id: string; compareText: string; caption: string } | null = null;

    if (running && algorithm === "rr" && sliceUsed >= options.quantum) {
      if (ready.length > 0) {
        jealous = {
          id: running.id,
          compareText: `${running.id} used its time quantum (${options.quantum}/${options.quantum}) — yielding CPU`,
          caption: `${running.id} used its time quantum and has to leave the CPU.`,
        };
        pushScene({
          at: time,
          cpu: running.id,
          cpuRemaining: running.remaining,
          ready: readyIds(),
          emoji: null,
          highlight: {
            tone: "compare",
            text: jealous.compareText,
          },
          caption: `${running.id} finished its time quantum of ${options.quantum}, so it must return to the ready queue.`,
        });
        ready.push(running);
        running = null;
      }
      sliceUsed = 0;
    }

    if (running && (algorithm === "srjf" || algorithm === "priority-preemptive") && ready.length > 0) {
      const best = [...ready].sort(compareReady)[0];
      const preempt =
        algorithm === "srjf"
          ? best.remaining < running.remaining
          : priorityBetter(best, running);
      if (preempt) {
        const compareText =
          algorithm === "srjf"
            ? `${best.id} (${best.remaining} left) < ${running.id} (${running.remaining} left) — ${best.id} preempts ${running.id}!`
            : `${best.id} (priority ${best.priority}) beats ${running.id} (priority ${running.priority}) — ${best.id} preempts ${running.id}!`;
        jealous = {
          id: running.id,
          compareText,
          caption:
            algorithm === "srjf"
              ? `${best.id} has a shorter remaining burst (${best.remaining} left, ${running.id} has ${running.remaining}), so ${running.id} leaves the CPU.`
              : `${best.id} has higher priority than ${running.id}, so ${running.id} leaves the CPU.`,
        };
        pushScene({
          at: time,
          cpu: running.id,
          cpuRemaining: running.remaining,
          ready: readyIds(),
          emoji: null,
          highlight: {
            tone: "compare",
            text: compareText,
          },
          caption: jealous.caption,
        });
        ready.push(running);
        running = null;
        sliceUsed = 0;
      }
    }

    if (jealous) {
      pushScene({
        at: time,
        cpu: null,
        cpuRemaining: null,
        ready: readyIds(),
        emoji: { id: jealous.id, mood: "jealous" },
        returningId: jealous.id,
        highlight: {
          tone: "preempt",
          text: `${jealous.id} moves back to the ready queue`,
        },
        caption: jealous.caption,
      });
    }

    let dispatched: SimProcess | null = null;
    if (!running) {
      dispatched = takeNext();
      if (!dispatched) break;
      if (dispatched.firstStart === null) dispatched.firstStart = time;
      running = dispatched;
      sliceUsed = 0;
      const others = arriving
        .map((process) => process.id)
        .filter((id) => id !== dispatched?.id);
      pushScene({
        at: time,
        cpu: dispatched.id,
        cpuRemaining: dispatched.remaining,
        ready: readyIds(),
        emoji: { id: dispatched.id, mood: "happy" },
        arrivedIds: others,
        highlight: {
          tone: "dispatch",
          text: `${dispatched.id} gets the CPU`,
        },
        caption:
          others.length > 0
            ? `${dispatched.id} gets the CPU (${dispatched.remaining} left). ${others.join(", ")} joins the ready queue.`
            : `${dispatched.id} gets the CPU (${dispatched.remaining} left).`,
      });
    }

    const runner = running;
    if (!runner) break;

    const tickStart = time;
    runner.remaining -= 1;
    sliceUsed += 1;
    time += 1;
    extendGantt(runner.id, tickStart, time);

    let finishedNow = false;
    if (runner.remaining === 0) {
      runner.completion = time;
      finishedNow = true;
      running = null;
      sliceUsed = 0;
    }

    const waitingArrivals = arriving.filter((process) => process.id !== runner.id);
    let caption = `${runner.id} runs from ${tickStart} to ${time} (${runner.remaining} left).`;
    if (!dispatched && !jealous && waitingArrivals.length > 0) {
      const names = waitingArrivals.map((process) => process.id).join(", ");
      caption = `${names} joined the ready queue. ${runner.id} runs from ${tickStart} to ${time} (${runner.remaining} left).`;
    }
    if (finishedNow) {
      caption = `${runner.id} runs from ${tickStart} to ${time} and finishes.`;
      if (!dispatched && !jealous && waitingArrivals.length > 0) {
        const names = waitingArrivals.map((process) => process.id).join(", ");
        caption = `${names} joined the ready queue. ${runner.id} runs from ${tickStart} to ${time} and finishes.`;
      }
    }

    pushScene({
      at: time,
      cpu: runner.id,
      cpuRemaining: runner.remaining,
      ready: readyIds(),
      emoji: null,
      caption,
    });

    if (time > 2000) {
      throw new Error("This schedule is longer than 2000 time units. Use smaller numbers for class.");
    }
  }

  const rows = snapshot();
  if (rows.some((row) => row.waiting === null || row.turnaround === null || row.response === null)) {
    throw new Error("The schedule did not finish every process.");
  }

  const avgWaiting = rows.reduce((sum, row) => sum + (row.waiting ?? 0), 0) / rows.length;
  const avgTurnaround = rows.reduce((sum, row) => sum + (row.turnaround ?? 0), 0) / rows.length;
  const avgResponse = rows.reduce((sum, row) => sum + (row.response ?? 0), 0) / rows.length;

  return { scenes, rows, gantt: cloneGantt(), avgWaiting, avgTurnaround, avgResponse };
}
