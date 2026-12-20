"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ALGORITHM_INFO,
  simulate,
  type AlgorithmId,
  type PriorityRank,
  type Scene,
  type Schedule,
} from "@/lib/scheduling";

type Draft = {
  key: string;
  id: string;
  arrival: string;
  burst: string;
  priority: string;
};

const COLORS = ["#c2410c", "#1d4e89", "#2f6f4e", "#7c3a6a", "#b45309", "#0f766e", "#9f1239", "#3f6212"];

const EXAMPLE: Draft[] = [
  { key: "p1", id: "P1", arrival: "0", burst: "5", priority: "2" },
  { key: "p2", id: "P2", arrival: "1", burst: "3", priority: "1" },
  { key: "p3", id: "P3", arrival: "2", burst: "8", priority: "4" },
  { key: "p4", id: "P4", arrival: "3", burst: "6", priority: "3" },
];

const SPEEDS = [
  { id: "slow", label: "Slow", emoji: 1100, hold: 1700 },
  { id: "class", label: "Class", emoji: 700, hold: 1200 },
  { id: "fast", label: "Fast", emoji: 360, hold: 560 },
] as const;

function formatAverage(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function cell(value: number | null) {
  return value === null ? "—" : String(value);
}

export default function SchedulerLab() {
  const [algorithm, setAlgorithm] = useState<AlgorithmId>("fcfs");
  const [priorityRank, setPriorityRank] = useState<PriorityRank>("smaller-wins");
  const [quantum, setQuantum] = useState("2");
  const [drafts, setDrafts] = useState<Draft[]>(EXAMPLE);
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [sceneIndex, setSceneIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]["id"]>("class");
  const [error, setError] = useState<string | null>(null);
  const [runKey, setRunKey] = useState("");

  const info = ALGORITHM_INFO.find((item) => item.id === algorithm) ?? ALGORITHM_INFO[0];
  const usesPriority = algorithm === "priority" || algorithm === "priority-preemptive";
  const scene: Scene | null = schedule?.scenes[sceneIndex] ?? null;
  const speedSetting = SPEEDS.find((item) => item.id === speed) ?? SPEEDS[1];

  const inputKey = JSON.stringify({ algorithm, priorityRank, quantum, drafts });
  const stale = schedule !== null && runKey !== inputKey;

  const colors = useMemo(() => {
    const map = new Map<string, string>();
    drafts.forEach((draft, index) => {
      if (draft.id.trim()) map.set(draft.id.trim(), COLORS[index % COLORS.length]);
    });
    return map;
  }, [drafts]);

  useEffect(() => {
    if (!playing || !schedule) return;
    const current = schedule.scenes[sceneIndex];
    if (!current) return;
    const atEnd = sceneIndex >= schedule.scenes.length - 1 && !current.emoji;
    const delay = atEnd ? 0 : current.emoji ? speedSetting.emoji : speedSetting.hold;
    const timer = window.setTimeout(() => {
      if (atEnd) {
        setPlaying(false);
        return;
      }
      setSceneIndex((index) => Math.min(index + 1, schedule.scenes.length - 1));
    }, delay);
    return () => window.clearTimeout(timer);
  }, [playing, schedule, sceneIndex, speedSetting]);

  function updateDraft(key: string, field: keyof Omit<Draft, "key">, value: string) {
    setDrafts((rows) => rows.map((row) => (row.key === key ? { ...row, [field]: value } : row)));
  }

  function addProcess() {
    setDrafts((rows) => {
      const numbers = rows.map((row) => Number(row.id.replace(/\D/g, ""))).filter((n) => n > 0);
      const next = Math.max(0, ...numbers) + 1;
      return [
        ...rows,
        {
          key: `new-${Date.now()}`,
          id: `P${next}`,
          arrival: "0",
          burst: "4",
          priority: "1",
        },
      ];
    });
  }

  function parseField(raw: string, message: string) {
    const trimmed = raw.trim();
    if (!trimmed) {
      throw new Error(message);
    }
    const value = Number(trimmed);
    if (!Number.isFinite(value)) {
      throw new Error(message);
    }
    return value;
  }

  function run() {
    try {
      const processes = drafts.map((draft) => {
        const name = draft.id.trim() || "Each process";
        return {
          id: draft.id.trim(),
          arrival: parseField(draft.arrival, `${name} needs a whole-number arrival time of 0 or more.`),
          burst: parseField(draft.burst, `${name} needs a burst time of at least 1.`),
          priority: parseField(draft.priority, `${name} needs a whole-number priority.`),
        };
      });
      const parsedQuantum =
        algorithm === "rr"
          ? parseField(quantum, "Time quantum must be a whole number of at least 1.")
          : Number(quantum);
      const result = simulate(processes, algorithm, {
        quantum: parsedQuantum,
        priorityRank,
      });
      setSchedule(result);
      setSceneIndex(0);
      setPlaying(true);
      setError(null);
      setRunKey(inputKey);
    } catch (caught) {
      setPlaying(false);
      setError(caught instanceof Error ? caught.message : "Could not build this schedule.");
    }
  }

  function step() {
    if (!schedule) return;
    setPlaying(false);
    setSceneIndex((index) => Math.min(index + 1, schedule.scenes.length - 1));
  }

  const rows = scene?.rows ?? [];
  const complete =
    rows.length > 0 && rows.every((row) => row.waiting !== null && row.turnaround !== null);
  const avgWaiting = complete
    ? rows.reduce((sum, row) => sum + (row.waiting ?? 0), 0) / rows.length
    : null;
  const avgTurnaround = complete
    ? rows.reduce((sum, row) => sum + (row.turnaround ?? 0), 0) / rows.length
    : null;

  return (
    <main className="min-h-screen bg-[#000000] text-[#ffffff]">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
        <header className="flex flex-col gap-2 border-b border-white/20 pb-4">
          <p className="text-xs font-semibold tracking-[0.18em] uppercase text-white/70">OS Lab</p>
          <h1 className="font-sans text-3xl font-semibold tracking-tight md:text-4xl">
            CPU scheduling
          </h1>
          <p className="max-w-3xl text-sm leading-6 text-white/80">
            Play a schedule and watch the ready queue, the Gantt chart, and the timing table.
            A happy face means a process just got the CPU. A jealous face means it was preempted
            and is going back to the ready queue. After that blink, processes are labeled P1, P2,
            and so on.
          </p>
        </header>

        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Scheduling algorithm">
            {ALGORITHM_INFO.map((item) => {
              const selected = item.id === algorithm;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setAlgorithm(item.id)}
                  className={`rounded-full border px-3 py-1.5 text-sm font-medium hover:cursor-pointer transition-colors ${
                    selected
                      ? "border-white bg-white text-black"
                      : "border-white/40 bg-black text-white hover:border-white hover:bg-white hover:text-black"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
          <p className="text-sm leading-6 text-white/80">{info.blurb}</p>
          {algorithm === "rr" ? (
            <label className="flex items-center gap-2 text-sm text-white">
              Time quantum
              <input
                value={quantum}
                onChange={(event) => setQuantum(event.target.value)}
                inputMode="numeric"
                className="w-16 rounded-md border border-white/50 bg-[#141414] px-2 py-1 font-mono text-white focus:border-white focus:outline-none"
              />
            </label>
          ) : null}
          {usesPriority ? (
            <fieldset className="flex flex-wrap gap-4 text-sm">
              <legend className="mb-1 font-medium">Which number is higher priority?</legend>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="priority-rank"
                  checked={priorityRank === "smaller-wins"}
                  onChange={() => setPriorityRank("smaller-wins")}
                />
                Smaller number
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="priority-rank"
                  checked={priorityRank === "larger-wins"}
                  onChange={() => setPriorityRank("larger-wins")}
                />
                Larger number
              </label>
            </fieldset>
          ) : null}
        </section>

        <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
          <section className="rounded-xl border border-[#1f1a17] bg-[#fffaf3] p-4 text-[#1f1a17]">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-semibold">Processes</h2>
              <button
                type="button"
                onClick={() => setDrafts(EXAMPLE.map((row) => ({ ...row })))}
                className="text-sm text-[#1f1a17] underline decoration-[#c2410c] underline-offset-2 hover:cursor-pointer hover:text-[#c2410c]"
              >
                Load example
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="text-left text-xs tracking-wide uppercase text-[#5c564f]">
                    <th className="pb-2 pr-2 font-medium">Process</th>
                    <th className="pb-2 pr-2 font-medium">Arrival</th>
                    <th className="pb-2 pr-2 font-medium">Burst</th>
                    {usesPriority ? <th className="pb-2 pr-2 font-medium">Priority</th> : null}
                    <th className="pb-2 font-medium" />
                  </tr>
                </thead>
                <tbody>
                  {drafts.map((draft) => (
                    <tr key={draft.key}>
                      <td className="py-1 pr-2">
                        <input
                          aria-label={`Name of ${draft.id || "process"}`}
                          value={draft.id}
                          onChange={(event) => updateDraft(draft.key, "id", event.target.value)}
                          className="w-16 rounded-md border border-[#1f1a17]/30 bg-white px-2 py-1 font-mono text-[#1f1a17] focus:border-[#c2410c] focus:outline-none"
                        />
                      </td>
                      <td className="py-1 pr-2">
                        <input
                          aria-label={`Arrival time of ${draft.id || "process"}`}
                          value={draft.arrival}
                          inputMode="numeric"
                          onChange={(event) => updateDraft(draft.key, "arrival", event.target.value)}
                          className="w-16 rounded-md border border-[#1f1a17]/30 bg-white px-2 py-1 font-mono text-[#1f1a17] focus:border-[#c2410c] focus:outline-none"
                        />
                      </td>
                      <td className="py-1 pr-2">
                        <input
                          aria-label={`Burst time of ${draft.id || "process"}`}
                          value={draft.burst}
                          inputMode="numeric"
                          onChange={(event) => updateDraft(draft.key, "burst", event.target.value)}
                          className="w-16 rounded-md border border-[#1f1a17]/30 bg-white px-2 py-1 font-mono text-[#1f1a17] focus:border-[#c2410c] focus:outline-none"
                        />
                      </td>
                      {usesPriority ? (
                        <td className="py-1 pr-2">
                          <input
                            aria-label={`Priority of ${draft.id || "process"}`}
                            value={draft.priority}
                            inputMode="numeric"
                            onChange={(event) => updateDraft(draft.key, "priority", event.target.value)}
                            className="w-16 rounded-md border border-[#1f1a17]/30 bg-white px-2 py-1 font-mono text-[#1f1a17] focus:border-[#c2410c] focus:outline-none"
                          />
                        </td>
                      ) : null}
                      <td className="py-1 text-right">
                        <button
                          type="button"
                          aria-label={`Remove ${draft.id || "process"}`}
                          onClick={() =>
                            setDrafts((rows) =>
                              rows.length === 1 ? rows : rows.filter((row) => row.key !== draft.key),
                            )
                          }
                          className="px-1 text-lg leading-none text-[#1f1a17] hover:cursor-pointer hover:text-[#9f1239]"
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              onClick={addProcess}
              className="mt-3 text-sm font-medium text-[#9a3412] hover:cursor-pointer hover:text-[#c2410c]"
            >
              + Add process
            </button>
            {error ? (
              <p className="mt-3 rounded-md bg-[#fde8e2] px-3 py-2 text-sm text-[#9f1239]" role="alert">
                {error}
              </p>
            ) : null}
          </section>

          <section className="flex flex-col gap-4 rounded-xl border border-[#1f1a17] bg-[#fffaf3] p-4 text-[#1f1a17]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={run}
                className="rounded-full bg-[#c2410c] px-4 py-2 text-sm font-semibold text-white hover:cursor-pointer hover:bg-[#9a3412]"
              >
                {schedule ? "Run again" : "Run"}
              </button>
              <button
                type="button"
                onClick={() => setPlaying((value) => !value)}
                disabled={!schedule}
                className="rounded-full border border-[#1f1a17] px-4 py-2 text-sm font-medium text-[#1f1a17] hover:cursor-pointer hover:bg-[#efe6d6] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {playing ? "Pause" : "Play"}
              </button>
              <button
                type="button"
                onClick={step}
                disabled={!schedule || sceneIndex >= (schedule?.scenes.length ?? 1) - 1}
                className="rounded-full border border-[#1f1a17] px-4 py-2 text-sm font-medium text-[#1f1a17] hover:cursor-pointer hover:bg-[#efe6d6] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Step
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setSceneIndex(0);
                }}
                disabled={!schedule}
                className="rounded-full border border-[#1f1a17] px-4 py-2 text-sm font-medium text-[#1f1a17] hover:cursor-pointer hover:bg-[#efe6d6] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Restart
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!schedule) return;
                  setPlaying(false);
                  setSceneIndex(schedule.scenes.length - 1);
                }}
                disabled={!schedule}
                className="rounded-full border border-[#1f1a17] px-4 py-2 text-sm font-medium text-[#1f1a17] hover:cursor-pointer hover:bg-[#efe6d6] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Skip to results
              </button>
              <div className="ml-auto flex gap-1" aria-label="Playback speed">
                {SPEEDS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSpeed(item.id)}
                    className={`rounded-full px-3 py-1 text-xs font-medium hover:cursor-pointer ${
                      speed === item.id
                        ? "bg-[#1f1a17] text-[#efe6d6]"
                        : "bg-[#efe6d6] text-[#1f1a17] hover:bg-[#e5d9c3]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {stale ? (
              <p className="text-sm text-[#9a3412]">
                The inputs changed. Run again to refresh this schedule.
              </p>
            ) : null}

            <Stage scene={scene} colors={colors} />
            <GanttChart scene={scene} colors={colors} />
            <p className="min-h-12 text-sm leading-6" aria-live="polite">
              {scene ? scene.caption : "Set the processes, pick an algorithm, and press Run."}
            </p>
          </section>
        </div>

        <section className="rounded-xl border border-[#1f1a17] bg-[#fffaf3] p-4 text-[#1f1a17]">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Timing</h2>
          {schedule && !complete ? (
            <p className="text-xs text-[#5c564f]">
              Waiting, response, and turnaround fill in as the schedule plays.
            </p>
          ) : null}
        </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#1f1a17] text-left text-xs tracking-wide uppercase">
                  <th className="py-2 pr-3 font-medium">Process</th>
                  <th className="py-2 pr-3 font-medium">Arrival</th>
                  <th className="py-2 pr-3 font-medium">Burst</th>
                  {usesPriority ? <th className="py-2 pr-3 font-medium">Priority</th> : null}
                  <th className="py-2 pr-3 font-medium">Completion</th>
                  <th className="py-2 pr-3 font-medium">Waiting</th>
                  <th className="py-2 pr-3 font-medium">Response</th>
                  <th className="py-2 font-medium">Turnaround</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={usesPriority ? 8 : 7} className="py-6 text-[#5c564f]">
                      The table fills in as the schedule plays. Waiting and turnaround appear when
                      a process finishes. Response appears the first time it gets the CPU.
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr key={row.id} className="border-b border-[#eadfce]">
                      <td className="py-2 pr-3 font-mono font-semibold">
                        <span
                          className="mr-2 inline-block h-2.5 w-2.5 rounded-full"
                          style={{ background: colors.get(row.id) ?? "#1f1a17" }}
                        />
                        {row.id}
                      </td>
                      <td className="py-2 pr-3 font-mono">{row.arrival}</td>
                      <td className="py-2 pr-3 font-mono">{row.burst}</td>
                      {usesPriority ? <td className="py-2 pr-3 font-mono">{row.priority}</td> : null}
                      <td className="py-2 pr-3 font-mono">{cell(row.completion)}</td>
                      <td className="py-2 pr-3 font-mono">{cell(row.waiting)}</td>
                      <td className="py-2 pr-3 font-mono">{cell(row.response)}</td>
                      <td className="py-2 font-mono">{cell(row.turnaround)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <AverageCard
              title="Average waiting time"
              formula="(waiting times) / number of processes"
              parts={complete ? rows.map((row) => row.waiting ?? 0) : null}
              value={avgWaiting}
            />
            <AverageCard
              title="Average turnaround time"
              formula="(turnaround times) / number of processes"
              parts={complete ? rows.map((row) => row.turnaround ?? 0) : null}
              value={avgTurnaround}
            />
          </div>
          <p className="mt-3 text-xs leading-5 text-[#5c564f]">
            Turnaround = completion − arrival. Waiting = turnaround − burst. Response = first time
            on the CPU − arrival. Ties go to the earlier arrival, then to the order in the process
            table. Equal remaining time, or equal priority, does not preempt the running process.
            In round robin, a process that arrives exactly when a quantum ends lines up before the
            process that just left the CPU.
          </p>
        </section>
      </div>
    </main>
  );
}

function AverageCard({
  title,
  formula,
  parts,
  value,
}: {
  title: string;
  formula: string;
  parts: number[] | null;
  value: number | null;
}) {
  return (
    <div className="rounded-lg bg-[#efe6d6] px-4 py-3">
      <p className="text-xs font-semibold tracking-wide uppercase">{title}</p>
      <p className="mt-1 font-mono text-2xl font-semibold">
        {value === null ? "—" : formatAverage(value)}
      </p>
      <p className="mt-1 font-mono text-xs text-[#4a433c]">
        {parts
          ? `(${parts.join(" + ")}) / ${parts.length} = ${value === null ? "—" : formatAverage(value)}`
          : formula}
      </p>
    </div>
  );
}

function Stage({ scene, colors }: { scene: Scene | null; colors: Map<string, string> }) {
  const emoji = scene?.emoji ?? null;
  return (
    <div className="grid gap-3 md:grid-cols-[180px_minmax(0,1fr)]">
      <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#c2410c] bg-[#fff1e8] px-3 py-4 text-center">
        <p className="text-xs font-semibold tracking-[0.16em] uppercase text-[#9a3412]">CPU</p>
        <div className="mt-2 flex min-h-24 items-center justify-center">
          {emoji?.mood === "happy" ? (
            <Face
              id={emoji.id}
              color={colors.get(emoji.id) ?? "#1f1a17"}
              mood="happy"
              label={`${emoji.id} gets the CPU`}
            />
          ) : emoji?.mood === "jealous" ? (
            <Face
              id={emoji.id}
              color={colors.get(emoji.id) ?? "#1f1a17"}
              mood="jealous"
              label={`${emoji.id} leaves the CPU`}
              leaving
            />
          ) : scene?.cpu ? (
            <ProcessChip id={scene.cpu} color={colors.get(scene.cpu) ?? "#1f1a17"} large />
          ) : (
            <span className="text-sm text-[#7a726a]">{scene ? "Idle" : "Waiting"}</span>
          )}
        </div>
        <p className="font-mono text-xs text-[#7a726a]">
          {scene ? `time ${scene.at}` : "time —"}
        </p>
      </div>

      <div className="rounded-xl border border-[#1f1a17] bg-[#f7f1e6] p-3">
        <p className="text-xs font-semibold tracking-[0.16em] uppercase text-[#245c4a]">
          Ready queue
        </p>
        <div className="mt-3 flex min-h-16 items-center gap-2 overflow-x-auto px-1">
          {scene && scene.ready.length > 0 ? (
            scene.ready.map((id) => {
              const returning = emoji?.mood === "jealous" && emoji.id === id;
              return (
                <ProcessChip
                  key={id}
                  id={id}
                  color={colors.get(id) ?? "#1f1a17"}
                  returning={returning}
                />
              );
            })
          ) : (
            <span className="text-sm text-[#7a726a]">Empty</span>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <p className="text-xs font-semibold tracking-[0.16em] uppercase text-[#5c564f]">Done</p>
          {scene && scene.finished.length > 0 ? (
            scene.finished.map((id) => (
              <span
                key={id}
                className="rounded-full border border-[#1f1a17]/15 bg-white px-2 py-0.5 font-mono text-xs text-[#1f1a17]"
              >
                {id}
              </span>
            ))
          ) : (
            <span className="text-xs text-[#7a726a]">None yet</span>
          )}
        </div>
      </div>
    </div>
  );
}

function Face({
  id,
  color,
  mood,
  label,
  leaving = false,
}: {
  id: string;
  color: string;
  mood: "happy" | "jealous";
  label: string;
  leaving?: boolean;
}) {
  return (
    <span
      role="img"
      aria-label={label}
      className={`emoji-pop inline-flex flex-col items-center text-5xl ${leaving ? "emoji-leave" : ""}`}
    >
      <span>{mood === "happy" ? "😄" : "😒"}</span>
      <span className="mt-1.5 inline-flex items-center gap-1">
        <span
          className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white"
          style={{ background: color }}
        >
          {id}
        </span>
        <span className="font-sans text-[10px] font-semibold tracking-wide text-[#1f1a17] uppercase">
          {mood === "happy" ? "Gets CPU" : "Back to queue"}
        </span>
      </span>
    </span>
  );
}

function ProcessChip({
  id,
  color,
  large = false,
  returning = false,
}: {
  id: string;
  color: string;
  large?: boolean;
  returning?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-lg font-mono font-semibold text-white ${
        large ? "min-w-16 px-4 py-3 text-xl" : "min-w-12 px-3 py-2 text-sm"
      } ${returning ? "opacity-60 outline-2 outline-dashed outline-[#1f1a17] outline-offset-2" : ""}`}
      style={{ background: color }}
      title={returning ? `${id} is returning to the ready queue` : id}
    >
      {id}
    </span>
  );
}

function GanttChart({ scene, colors }: { scene: Scene | null; colors: Map<string, string> }) {
  const segments = scene?.gantt ?? [];
  const end = segments.length > 0 ? segments[segments.length - 1].end : 0;
  const marks = [...new Set(segments.flatMap((segment) => [segment.start, segment.end]))];

  return (
    <div>
      <p className="mb-2 text-xs font-semibold tracking-[0.16em] uppercase">Gantt chart</p>
      {segments.length === 0 ? (
        <div className="flex h-16 items-center rounded-lg border border-dashed border-[#d7cfc3] px-3 text-sm text-[#7a726a]">
          The chart appears when a process runs.
        </div>
      ) : (
        <div className="overflow-x-auto pb-1">
          <div style={{ width: Math.max(end * 52, 320) }}>
            <div className="flex h-14 overflow-hidden rounded-lg border border-[#1f1a17]">
              {segments.map((segment, index) => (
                <div
                  key={`${segment.id ?? "idle"}-${segment.start}-${index}`}
                  className="flex items-center justify-center border-r border-[#1f1a17]/30 font-mono text-xs font-semibold text-white last:border-r-0"
                  style={{
                    width: `${((segment.end - segment.start) / end) * 100}%`,
                    background: segment.id
                      ? (colors.get(segment.id) ?? "#1f1a17")
                      : "repeating-linear-gradient(135deg, #d6d3d1, #d6d3d1 6px, #e7e5e4 6px, #e7e5e4 12px)",
                    color: segment.id ? "white" : "#44403c",
                  }}
                  title={
                    segment.id
                      ? `${segment.id}: ${segment.start} → ${segment.end}`
                      : `Idle: ${segment.start} → ${segment.end}`
                  }
                >
                  {segment.id ?? "idle"}
                </div>
              ))}
            </div>
            <div className="relative mt-1 h-5">
              {marks.map((mark) => (
                <span
                  key={mark}
                  className="absolute -translate-x-1/2 font-mono text-[11px]"
                  style={{ left: `${end === 0 ? 0 : (mark / end) * 100}%` }}
                >
                  {mark}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
