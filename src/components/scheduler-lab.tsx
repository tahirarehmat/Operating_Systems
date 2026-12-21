"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  ALGORITHM_INFO,
  simulate,
  type AlgorithmId,
  type HighlightBadge,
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
  { id: "slow", label: "Slow", emoji: 1400, hold: 1500, pause: 2100, travel: 2200 },
  { id: "class", label: "Class", emoji: 1050, hold: 1000, pause: 1450, travel: 1600 },
  { id: "fast", label: "Fast", emoji: 450, hold: 400, pause: 650, travel: 750 },
] as const;

const HIGHLIGHT_COLORS: Record<
  HighlightBadge["tone"],
  { backgroundColor: string; borderColor: string; color: string }
> = {
  arrival: { backgroundColor: "#e0f2fe", borderColor: "#0369a1", color: "#0c4a6e" },
  compare: { backgroundColor: "#fef3c7", borderColor: "#b45309", color: "#78350f" },
  preempt: { backgroundColor: "#ffe4e6", borderColor: "#be123c", color: "#881337" },
  dispatch: { backgroundColor: "#dcfce7", borderColor: "#15803d", color: "#14532d" },
};

function pickCalloutPlacement(
  sceneIndex: number,
  scene: Scene,
): { target: "ready" | "gantt"; rotate: number; offsetX: number } {
  const seed = `${sceneIndex}:${scene.at}:${scene.highlight?.tone ?? ""}:${scene.highlight?.text ?? ""}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const value = Math.abs(hash);
  return {
    target: value % 2 === 0 ? "ready" : "gantt",
    rotate: (value % 7) - 3,
    offsetX: ((value >>> 4) % 9) - 4,
  };
}

function sceneDelay(
  scene: Scene,
  speedSetting: (typeof SPEEDS)[number],
) {
  if (scene.returningId) return speedSetting.travel;
  if (scene.highlight?.tone === "arrival" || scene.highlight?.tone === "compare") {
    return speedSetting.pause;
  }
  if (scene.emoji) return speedSetting.emoji;
  return speedSetting.hold;
}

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
    const delay = atEnd ? 0 : sceneDelay(current, speedSetting);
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

  const currentDelay = scene ? sceneDelay(scene, speedSetting) : speedSetting.hold;
  const calloutPlacement = scene?.highlight ? pickCalloutPlacement(sceneIndex, scene) : null;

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

        <div className="flex flex-col gap-5">
          <div
            className={`grid items-stretch gap-4 ${
              usesPriority
                ? "lg:grid-cols-[372px_minmax(0,1fr)]"
                : "lg:grid-cols-[310px_minmax(0,1fr)]"
            }`}
          >
            <section className="flex flex-col rounded-xl border border-[#1f1a17] bg-[#fffaf3] p-4 text-[#1f1a17]">
              <div className="mb-2.5 flex items-center justify-between gap-2">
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
                      <th className="pb-1.5 pr-2 font-medium">Process</th>
                      <th className="pb-1.5 pr-2 font-medium">Arrival</th>
                      <th className="pb-1.5 pr-2 font-medium">Burst</th>
                      {usesPriority ? <th className="pb-1.5 pr-2 font-medium">Priority</th> : null}
                      <th className="w-6 pb-1.5 font-medium" />
                    </tr>
                  </thead>
                  <tbody>
                    {drafts.map((draft) => {
                      const trimmedId = draft.id.trim();
                      const isArriving = Boolean(
                        trimmedId && scene?.arrivedIds.includes(trimmedId),
                      );
                      const isRunning = Boolean(trimmedId && scene?.cpu === trimmedId);
                      const rowBg = isArriving
                        ? "#e0f2fe"
                        : isRunning
                          ? "#fff1e8"
                          : undefined;
                      return (
                        <tr
                          key={draft.key}
                          className="transition-colors duration-200"
                          style={{ backgroundColor: rowBg }}
                        >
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
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <button
                type="button"
                onClick={addProcess}
                className="mt-2.5 self-start text-sm font-medium text-[#9a3412] hover:cursor-pointer hover:text-[#c2410c]"
              >
                + Add process
              </button>
              {error ? (
                <p className="mt-3 rounded-md bg-[#fde8e2] px-3 py-2 text-sm text-[#9f1239]" role="alert">
                  {error}
                </p>
              ) : null}
            </section>

            <section className="flex flex-col gap-3 rounded-xl border border-[#1f1a17] bg-[#fffaf3] p-4 text-[#1f1a17]">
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

              <Stage
                scene={scene}
                sceneIndex={sceneIndex}
                colors={colors}
                callout={
                  scene?.highlight && calloutPlacement?.target === "ready"
                    ? {
                        highlight: scene.highlight,
                        rotate: calloutPlacement.rotate,
                        offsetX: calloutPlacement.offsetX,
                        duration: currentDelay,
                        playing,
                      }
                    : null
                }
              />
              <p className="min-h-6 text-sm leading-6" aria-live="polite">
                {scene ? scene.caption : "Set the processes, pick an algorithm, and press Run."}
              </p>
            </section>
          </div>

          <section className="relative rounded-xl border border-[#1f1a17] bg-[#fffaf3] p-4 text-[#1f1a17]">
            <GanttChart
              scene={scene}
              colors={colors}
              totalTime={schedule?.gantt[schedule.gantt.length - 1]?.end ?? 0}
              segmentCount={schedule?.gantt.length ?? 0}
            />
            {scene?.highlight && calloutPlacement?.target === "gantt" ? (
              <FloatingCallout
                key={`${sceneIndex}-${scene.highlight.tone}-${scene.highlight.text}`}
                highlight={scene.highlight}
                rotate={calloutPlacement.rotate}
                offsetX={calloutPlacement.offsetX}
                duration={currentDelay}
                playing={playing}
              />
            ) : null}
          </section>
          {scene?.returningId ? (
            <FlyingReturnChip
              key={`${sceneIndex}-${scene.returningId}`}
              id={scene.returningId}
              color={colors.get(scene.returningId) ?? "#1f1a17"}
              duration={Math.round(speedSetting.travel * 0.72)}
            />
          ) : null}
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

type CalloutProps = {
  highlight: HighlightBadge;
  rotate: number;
  offsetX: number;
  duration: number;
  playing: boolean;
};

function FloatingCallout({ highlight, rotate, offsetX, duration, playing }: CalloutProps) {
  const palette = HIGHLIGHT_COLORS[highlight.tone];
  const style = {
    ...palette,
    left: `${50 + offsetX}%`,
    top: "50%",
    "--callout-rotate": `${rotate}deg`,
    "--callout-duration": `${duration}ms`,
  } as CSSProperties;

  return (
    <div
      className={`pointer-events-none absolute z-20 max-w-[92%] rounded-2xl border-2 px-5 py-3 text-center text-base font-extrabold tracking-tight shadow-2xl sm:text-lg ${
        playing ? "callout-blink" : "callout-stay"
      }`}
      style={style}
    >
      {highlight.text}
    </div>
  );
}

function Stage({
  scene,
  sceneIndex,
  colors,
  callout,
}: {
  scene: Scene | null;
  sceneIndex: number;
  colors: Map<string, string>;
  callout: CalloutProps | null;
}) {
  const emoji = scene?.emoji ?? null;
  const arrivedSet = new Set(scene?.arrivedIds ?? []);

  return (
    <div className="grid gap-3 md:grid-cols-[160px_minmax(0,1fr)]">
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
          {scene?.cpuRemaining !== null && scene?.cpuRemaining !== undefined && !emoji
            ? ` · ${scene.cpuRemaining === 0 ? "done" : `${scene.cpuRemaining} left`}`
            : ""}
        </p>
      </div>

      <div className="relative rounded-xl border border-[#1f1a17] bg-[#f7f1e6] p-3">
        <p className="text-xs font-semibold tracking-[0.16em] uppercase text-[#245c4a]">
          Ready queue
        </p>
        <div className="mt-2 flex min-h-[72px] items-end gap-2 overflow-x-auto px-1 py-1.5">
          {scene && scene.ready.length > 0 ? (
            scene.ready.map((id) => {
              const returning = scene.returningId === id;
              const isNew = arrivedSet.has(id);
              return (
                <ProcessChip
                  key={id}
                  id={id}
                  color={colors.get(id) ?? "#1f1a17"}
                  returning={returning}
                  isNew={isNew}
                />
              );
            })
          ) : (
            <span className="pb-2 text-sm text-[#7a726a]">Empty</span>
          )}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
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
        {callout ? (
          <FloatingCallout
            key={`${sceneIndex}-${callout.highlight.tone}-${callout.highlight.text}`}
            {...callout}
          />
        ) : null}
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
  isNew = false,
}: {
  id: string;
  color: string;
  large?: boolean;
  returning?: boolean;
  isNew?: boolean;
}) {
  return (
    <span className="inline-flex flex-col items-center gap-1">
      {isNew ? (
        <span
          className="rounded-full px-1.5 py-0.5 font-sans text-[9px] leading-none font-bold tracking-wide text-white uppercase"
          style={{ backgroundColor: "#0369a1" }}
        >
          new
        </span>
      ) : null}
      <span
        data-ready-returning={returning ? "true" : undefined}
        className={`inline-flex items-center justify-center rounded-lg font-mono font-semibold text-white ${
          large ? "min-w-16 px-4 py-3 text-xl" : "min-w-12 px-3 py-2 text-sm"
        } ${returning ? "opacity-55 outline-2 outline-dashed outline-[#1f1a17] outline-offset-2" : ""} ${
          isNew ? "emoji-pop" : ""
        }`}
        style={{
          background: color,
          boxShadow: isNew ? "0 0 0 2px #f7f1e6, 0 0 0 4px #0369a1" : undefined,
        }}
        title={
          returning
            ? `${id} is returning to the ready queue`
            : isNew
              ? `${id} just arrived`
              : id
        }
      >
        {id}
      </span>
    </span>
  );
}

function FlyingReturnChip({
  id,
  color,
  duration,
}: {
  id: string;
  color: string;
  duration: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const source = document.querySelector<HTMLElement>('[data-gantt-active="true"]');
    const target = document.querySelector<HTMLElement>('[data-ready-returning="true"]');
    if (!source || !target) return;

    const from = source.getBoundingClientRect();
    const to = target.getBoundingClientRect();
    const startX = from.left + from.width / 2;
    const startY = from.top + from.height / 2;
    const endX = to.left + to.width / 2;
    const endY = to.top + to.height / 2;
    const arcX = (startX + endX) / 2;
    const arcY = Math.min(startY, endY) - 42;

    const animation = node.animate(
      [
        {
          transform: `translate(${startX}px, ${startY}px) translate(-50%, -50%) scale(1.18)`,
          opacity: 0.95,
          offset: 0,
        },
        {
          transform: `translate(${arcX}px, ${arcY}px) translate(-50%, -50%) scale(1.12) rotate(-6deg)`,
          opacity: 1,
          offset: 0.45,
        },
        {
          transform: `translate(${endX}px, ${endY}px) translate(-50%, -50%) scale(1.06) rotate(0deg)`,
          opacity: 1,
          offset: 0.85,
        },
        {
          transform: `translate(${endX}px, ${endY}px) translate(-50%, -50%) scale(1)`,
          opacity: 0,
          offset: 1,
        },
      ],
      {
        duration,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "forwards",
      },
    );

    return () => animation.cancel();
  }, [duration]);

  return (
    <span
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 z-50 inline-flex min-w-12 items-center justify-center rounded-lg border-2 border-white px-3 py-2 font-mono text-sm font-semibold text-white opacity-0 shadow-xl"
      style={{ background: color }}
    >
      {id}
    </span>
  );
}

function GanttChart({
  scene,
  colors,
  totalTime,
  segmentCount,
}: {
  scene: Scene | null;
  colors: Map<string, string>;
  totalTime: number;
  segmentCount: number;
}) {
  const segments = scene?.gantt ?? [];
  const end = segments.length > 0 ? segments[segments.length - 1].end : 0;
  const scaleEnd = totalTime > 0 ? totalTime : end;
  const marks = [...new Set(segments.flatMap((segment) => [segment.start, segment.end]))];
  const minChartWidth = Math.max(Math.max(segmentCount, segments.length) * 44, 320);

  return (
    <div>
      <p className="mb-2 text-xs font-semibold tracking-[0.16em] uppercase">Gantt chart</p>
      {segments.length === 0 ? (
        <div className="flex h-16 items-center rounded-lg border border-dashed border-[#d7cfc3] px-3 text-sm text-[#7a726a]">
          The chart appears when a process runs.
        </div>
      ) : (
        <div className="overflow-x-auto pb-1">
          <div className="w-full" style={{ minWidth: minChartWidth }}>
            <div className="flex h-14 overflow-hidden rounded-lg border border-[#1f1a17] bg-[#efe6d6]/70">
              {segments.map((segment, index) => {
                const isReturningSource =
                  Boolean(scene?.returningId) &&
                  index === segments.length - 1 &&
                  segment.id === scene?.returningId;
                return (
                  <div
                    key={`${segment.id ?? "idle"}-${segment.start}-${index}`}
                    data-gantt-active={isReturningSource ? "true" : undefined}
                    className={`flex items-center justify-center border-r border-[#1f1a17]/30 font-mono text-xs font-semibold text-white last:border-r-0 transition-[width] duration-200 ${
                      isReturningSource ? "gantt-returning" : ""
                    }`}
                    style={{
                      width: `${scaleEnd === 0 ? 0 : ((segment.end - segment.start) / scaleEnd) * 100}%`,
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
                );
              })}
            </div>
            <div className="relative mt-1 h-5">
              {marks.map((mark, index) => {
                const isFirst = index === 0;
                const isLast = mark === scaleEnd;
                const align = isFirst
                  ? "translate-x-0"
                  : isLast
                    ? "-translate-x-full"
                    : "-translate-x-1/2";
                return (
                  <span
                    key={mark}
                    className={`absolute ${align} font-mono text-[11px]`}
                    style={{ left: `${scaleEnd === 0 ? 0 : (mark / scaleEnd) * 100}%` }}
                  >
                    {mark}
                  </span>
                );
              })}
              {end < scaleEnd ? (
                <span
                  className="absolute -translate-x-full font-mono text-[11px] text-[#7a726a]"
                  style={{ left: "100%" }}
                >
                  {scaleEnd}
                </span>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
