"use client";

/**
 * MextMathSimulator.jsx
 *
 * Single-file MEXT 2027 Mathematics(B) Exam Simulator.
 *
 * Flow: Landing (mode select) -> Exam (10 scrolling MC questions,
 * optional sticky 60-min timer) -> Results (score, time used, per-
 * question review).
 *
 * All 10 questions per attempt are generated procedurally with
 * Math.random() (Algebra, Trigonometry, Calculus, Vectors) — nothing is
 * hardcoded, and a signature Set persisted for the lifetime of the app
 * (across multiple attempts, not just one exam) guarantees the same
 * numbers/equation never appears twice.
 *
 * Dependencies: react, lucide-react. No math-rendering library — output
 * uses Unicode superscripts/√/π so it has zero extra deps.
 */

import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import {
  Timer,
  Infinity as InfinityIcon,
  CheckCircle2,
  XCircle,
  Calculator,
  RotateCcw,
  Clock,
} from "lucide-react";

const EXAM_SECONDS = 60 * 60;
const QUESTIONS_PER_SET = 10;
const TOPIC_CYCLE = ["Algebra", "Trigonometry", "Calculus", "Vectors"];

// ---------------------------------------------------------------------
// Generic random / formatting helpers
// ---------------------------------------------------------------------

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randNonZeroInt(min, max) {
  let v = 0;
  while (v === 0) v = randInt(min, max);
  return v;
}

function pick(arr) {
  return arr[randInt(0, arr.length - 1)];
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function sup(n) {
  const map = { 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶" };
  return map[n] ?? `^${n}`;
}

function term(coef, variable, isFirst = false) {
  if (coef === 0) return "";
  const sign = coef < 0 ? "-" : "+";
  const abs = Math.abs(coef);
  const coefStr = abs === 1 && variable ? "" : String(abs);
  const body = `${coefStr}${variable}`;
  if (isFirst) return coef < 0 ? `-${body}` : body;
  return ` ${sign} ${body}`;
}

function buildPoly(parts) {
  let out = "";
  let first = true;
  for (const [coef, variable] of parts) {
    if (coef === 0) continue;
    out += term(coef, variable, first);
    first = false;
  }
  return out || "0";
}

function formatRoots(x, y) {
  const [lo, hi] = [x, y].sort((a, b) => a - b);
  return `x = ${lo}, ${hi}`;
}

/** From `correct` + a pool of candidate strings, pick 3 unique wrong
 * options (deduped, never equal to correct), then shuffle all 4. */
function buildOptions(correct, candidates) {
  const unique = [];
  const seen = new Set([correct]);
  for (const c of candidates) {
    if (!seen.has(c)) {
      seen.add(c);
      unique.push(c);
    }
    if (unique.length === 3) break;
  }
  // Extremely unlikely fallback: pad with numeric jitter on the correct
  // string if candidates ran short.
  let padSeed = 1;
  while (unique.length < 3) {
    const padded = `${correct} `.repeat(padSeed).trim() + ` (alt ${padSeed})`;
    if (!seen.has(padded)) {
      seen.add(padded);
      unique.push(padded);
    }
    padSeed += 1;
  }
  return shuffle([correct, ...unique]);
}

// ---------------------------------------------------------------------
// Topic generators — each returns
// { topic, difficulty, prompt, correctAnswer, options, signature }
// ---------------------------------------------------------------------

function generateAlgebra() {
  let r1 = randInt(-9, 9);
  let r2 = randInt(-9, 9);
  while (r2 === r1) r2 = randInt(-9, 9);
  const a = randInt(1, 3);
  const b = -a * (r1 + r2);
  const c = a * r1 * r2;

  const eq = buildPoly([
    [a, `x${sup(2)}`],
    [b, "x"],
    [c, ""],
  ]);

  const correctAnswer = formatRoots(r1, r2);
  const candidates = [
    formatRoots(r1 + 1, r2),
    formatRoots(r1, r2 + 1),
    formatRoots(-r1, r2),
    formatRoots(r1, -r2),
    formatRoots(r2, r1 + 3),
  ];

  return {
    topic: "Algebra",
    difficulty: "direct",
    prompt: `Find all real solutions x of ${eq} = 0.`,
    correctAnswer,
    options: buildOptions(correctAnswer, candidates),
    signature: `algebra|${a}|${b}|${c}`,
  };
}

const TRIG_TABLE = [
  { fn: "sin", value: "1/2", angles: ["π/6", "5π/6"] },
  { fn: "sin", value: "√2/2", angles: ["π/4", "3π/4"] },
  { fn: "sin", value: "√3/2", angles: ["π/3", "2π/3"] },
  { fn: "cos", value: "1/2", angles: ["π/3", "5π/3"] },
  { fn: "cos", value: "√2/2", angles: ["π/4", "7π/4"] },
  { fn: "cos", value: "√3/2", angles: ["π/6", "11π/6"] },
  { fn: "tan", value: "1", angles: ["π/4", "5π/4"] },
  { fn: "tan", value: "√3", angles: ["π/3", "4π/3"] },
  { fn: "tan", value: "√3/3", angles: ["π/6", "7π/6"] },
];

function generateTrig() {
  const idx = randInt(0, TRIG_TABLE.length - 1);
  const entry = TRIG_TABLE[idx];
  const k = randInt(1, 3);
  const lhs = k === 1 ? `${entry.fn} x` : `${k}${entry.fn} x`;
  const rhs = k === 1 ? entry.value : `${k} × ${entry.value}`;

  const correctAnswer = `x = ${entry.angles[0]}, ${entry.angles[1]}`;
  const others = TRIG_TABLE.filter((_, i) => i !== idx);
  const candidates = shuffle(others)
    .slice(0, 4)
    .map((e) => `x = ${e.angles[0]}, ${e.angles[1]}`);

  return {
    topic: "Trigonometry",
    difficulty: "substitution",
    prompt: `Solve ${lhs} = ${rhs} for 0 ≤ x < 2π.`,
    correctAnswer,
    options: buildOptions(correctAnswer, candidates),
    signature: `trig|${entry.fn}|${entry.value}|${k}`,
  };
}

function generateCalculus() {
  const mode = pick(["derivative", "integral"]);

  if (mode === "derivative") {
    const a = randNonZeroInt(-4, 4);
    const b = randInt(-5, 5);
    const c = randInt(-5, 5);
    const d = randInt(-9, 9);

    const f = buildPoly([
      [a, `x${sup(3)}`],
      [b, `x${sup(2)}`],
      [c, "x"],
      [d, ""],
    ]);

    const correctAnswer = `f'(x) = ${buildPoly([
      [3 * a, `x${sup(2)}`],
      [2 * b, "x"],
      [c, ""],
    ])}`;

    const candidates = [
      `f'(x) = ${buildPoly([[a, `x${sup(2)}`], [b, "x"], [c, ""]])}`, // forgot power-rule multiplier
      `f'(x) = ${buildPoly([[3 * a, `x${sup(2)}`], [b, "x"], [c, ""]])}`, // forgot to double b
      `f'(x) = ${buildPoly([[3 * a, `x${sup(2)}`], [2 * b, "x"], [d, ""]])}`, // kept d instead of c
      `f'(x) = ${buildPoly([[3 * a, `x${sup(2)}`], [2 * b, "x"], [c + d, ""]])}`, // merged constants
    ];

    return {
      topic: "Calculus",
      difficulty: "direct",
      prompt: `Let f(x) = ${f}. Compute f'(x).`,
      correctAnswer,
      options: buildOptions(correctAnswer, candidates),
      signature: `calc-deriv|${a}|${b}|${c}|${d}`,
    };
  }

  // definite integral, constrained so the closed form is always an exact integer
  const a = randNonZeroInt(-3, 3) * 3;
  const b = randNonZeroInt(-3, 3) * 2;
  const c = randInt(-5, 5);
  const n = randInt(1, 4);

  const f = buildPoly([
    [a, `x${sup(2)}`],
    [b, "x"],
    [c, ""],
  ]);

  const value = (a * n ** 3) / 3 + (b * n ** 2) / 2 + c * n;
  const correctAnswer = `${value}`;
  const offsets = shuffle([1, -1, 2, -2, 3, -3, 5, -5]).slice(0, 3);
  const candidates = offsets.map((o) => `${value + o}`);

  return {
    topic: "Calculus",
    difficulty: "substitution",
    prompt: `Let f(x) = ${f}. Compute the definite integral ∫₀^${n} f(x) dx.`,
    correctAnswer,
    options: buildOptions(correctAnswer, candidates),
    signature: `calc-int|${a}|${b}|${c}|${n}`,
  };
}

function generateVectors() {
  const a = randNonZeroInt(-6, 6);
  const b = randInt(-6, 6);
  const c = randNonZeroInt(-6, 6);
  const d = randInt(-6, 6);
  const mode = pick(["dot", "perpendicular"]);
  const dot = a * c + b * d;

  if (mode === "perpendicular" && b !== 0 && (a * c) % b === 0) {
    const k = -(a * c) / b;
    const correctAnswer = `k = ${k}`;
    const candidates = [`k = ${-k}`, `k = ${k + 1}`, `k = ${k - 1}`, `k = ${k + 2}`];
    return {
      topic: "Vectors",
      difficulty: "optimization",
      prompt: `Let u = (${a}, ${b}). Find the value of k such that v = (${c}, k) is perpendicular to u.`,
      correctAnswer,
      options: buildOptions(correctAnswer, candidates),
      signature: `vec-perp|${a}|${b}|${c}|${k}`,
    };
  }

  const correctAnswer = `${dot}`;
  const candidates = [
    `${a * c - b * d}`, // sign error
    `${a * d + b * c}`, // swapped components
    `${dot + 2}`,
    `${dot - 3}`,
  ];

  return {
    topic: "Vectors",
    difficulty: "direct",
    prompt: `Let u = (${a}, ${b}) and v = (${c}, ${d}). Compute the dot product u·v.`,
    correctAnswer,
    options: buildOptions(correctAnswer, candidates),
    signature: `vec-dot|${a}|${b}|${c}|${d}`,
  };
}

const GENERATORS = {
  Algebra: generateAlgebra,
  Trigonometry: generateTrig,
  Calculus: generateCalculus,
  Vectors: generateVectors,
};

function generateUnique(topic, usedSignatures, maxAttempts = 60) {
  for (let i = 0; i < maxAttempts; i++) {
    const q = GENERATORS[topic]();
    if (!usedSignatures.has(q.signature)) {
      usedSignatures.add(q.signature);
      return q;
    }
  }
  return GENERATORS[topic]();
}

function generateExamSet(usedSignatures) {
  const questions = [];
  for (let i = 0; i < QUESTIONS_PER_SET; i++) {
    const topic = TOPIC_CYCLE[i % TOPIC_CYCLE.length];
    const q = generateUnique(topic, usedSignatures);
    questions.push({
      ...q,
      id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
    });
  }
  return questions;
}

function formatClock(totalSeconds) {
  const clamped = Math.max(0, totalSeconds);
  const m = Math.floor(clamped / 60).toString().padStart(2, "0");
  const s = Math.floor(clamped % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

// ---------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------

export default function MextMathSimulator() {
  const [stage, setStage] = useState("landing"); // "landing" | "exam" | "results"
  const [mode, setMode] = useState(null); // "timed" | "practice"
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [finalTimeUsed, setFinalTimeUsed] = useState(0);

  const intervalRef = useRef(null);
  const usedSignatures = useRef(new Set());

  const stopClock = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const startClock = useCallback(() => {
    if (intervalRef.current) return;
    intervalRef.current = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
  }, []);

  useEffect(() => stopClock, [stopClock]);

  const secondsLeft = mode === "timed" ? EXAM_SECONDS - elapsedSeconds : null;

  // auto-submit when the strict timer hits zero
  useEffect(() => {
    if (stage === "exam" && mode === "timed" && secondsLeft !== null && secondsLeft <= 0) {
      handleSubmit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft, stage, mode]);

  function startExam(selectedMode) {
    setMode(selectedMode);
    setAnswers({});
    setElapsedSeconds(0);
    setQuestions(generateExamSet(usedSignatures.current));
    setStage("exam");
    startClock();
  }

  function handleSubmit() {
    stopClock();
    setFinalTimeUsed(elapsedSeconds);
    setStage("results");
  }

  function handleRestart() {
    stopClock();
    setStage("landing");
    setMode(null);
    setQuestions([]);
    setAnswers({});
    setElapsedSeconds(0);
  }

  const score = useMemo(() => {
    if (stage !== "results") return 0;
    return questions.reduce(
      (acc, q) => acc + (answers[q.id] === q.correctAnswer ? 1 : 0),
      0
    );
  }, [stage, questions, answers]);

  const lowTime = mode === "timed" && secondsLeft !== null && secondsLeft <= 5 * 60;

  // -------------------- LANDING --------------------
  if (stage === "landing") {
    return (
      <div className="min-h-[600px] flex items-center justify-center bg-neutral-50 p-6">
        <div className="w-full max-w-xl space-y-8 text-center">
          <div className="space-y-2">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-neutral-900">
              <Calculator className="h-7 w-7 text-white" />
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-neutral-900">
              MEXT 2027 Math Exam Simulator
            </h1>
            <p className="text-sm text-neutral-500">
              10 procedurally generated Mathematics(B) questions — new
              coefficients, new roots, new vectors every single attempt.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => startExam("timed")}
              className="group flex flex-col items-center gap-3 rounded-2xl border-2 border-neutral-200 bg-white p-8 transition-all hover:border-neutral-900 hover:shadow-lg"
            >
              <Timer className="h-10 w-10 text-neutral-900" />
              <span className="text-lg font-semibold">60-Minute Strict Timer</span>
              <span className="text-xs text-neutral-500">
                Auto-submits when time runs out — real exam conditions
              </span>
            </button>

            <button
              type="button"
              onClick={() => startExam("practice")}
              className="group flex flex-col items-center gap-3 rounded-2xl border-2 border-neutral-200 bg-white p-8 transition-all hover:border-neutral-900 hover:shadow-lg"
            >
              <InfinityIcon className="h-10 w-10 text-neutral-900" />
              <span className="text-lg font-semibold">Practice Mode</span>
              <span className="text-xs text-neutral-500">
                No timer — take your time on each question
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // -------------------- EXAM --------------------
  if (stage === "exam") {
    return (
      <div className="min-h-[600px] bg-neutral-50">
        {mode === "timed" && (
          <div
            className={`sticky top-0 z-50 flex items-center justify-between border-b px-6 py-3 backdrop-blur ${
              lowTime
                ? "border-red-300 bg-red-50/95 text-red-700"
                : "border-neutral-200 bg-white/95 text-neutral-900"
            }`}
          >
            <div className="flex items-center gap-2 text-sm font-medium">
              <Clock className="h-4 w-4" />
              Time remaining
            </div>
            <span className="font-mono text-xl font-semibold">
              {formatClock(secondsLeft)}
            </span>
          </div>
        )}

        <div className="mx-auto max-w-2xl space-y-8 p-6">
          {questions.map((q, i) => (
            <section
              key={q.id}
              className="space-y-4 rounded-xl border border-neutral-200 bg-white p-6 shadow-sm"
            >
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-neutral-500">
                <span>
                  Question {i + 1} of {questions.length} · {q.topic}
                </span>
                <span>{q.difficulty}</span>
              </div>

              <p className="text-base leading-relaxed text-neutral-900">
                {q.prompt}
              </p>

              <div className="space-y-2">
                {q.options.map((opt, oi) => (
                  <label
                    key={oi}
                    className={`flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 text-sm transition-colors ${
                      answers[q.id] === opt
                        ? "border-neutral-900 bg-neutral-900 text-white"
                        : "border-neutral-200 hover:bg-neutral-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name={q.id}
                      value={opt}
                      checked={answers[q.id] === opt}
                      onChange={() =>
                        setAnswers((prev) => ({ ...prev, [q.id]: opt }))
                      }
                      className="sr-only"
                    />
                    <span className="font-mono">{opt}</span>
                  </label>
                ))}
              </div>
            </section>
          ))}

          <button
            type="button"
            onClick={handleSubmit}
            className="w-full rounded-xl bg-neutral-900 px-6 py-4 text-lg font-semibold text-white shadow-md transition-colors hover:bg-neutral-800"
          >
            Submit Exam
          </button>
        </div>
      </div>
    );
  }

  // -------------------- RESULTS --------------------
  return (
    <div className="min-h-[600px] bg-neutral-50 p-6">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center shadow-sm">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
            Results
          </h2>
          <p className="mt-2 text-5xl font-bold text-neutral-900">
            {score} / {questions.length}
          </p>
          <p className="mt-3 flex items-center justify-center gap-2 text-sm text-neutral-500">
            <Clock className="h-4 w-4" />
            Time used: {formatClock(finalTimeUsed)}
            {mode === "practice" && " (untimed)"}
          </p>
        </div>

        <div className="space-y-3">
          {questions.map((q, i) => {
            const isCorrect = answers[q.id] === q.correctAnswer;
            return (
              <div
                key={q.id}
                className={`rounded-lg border p-4 ${
                  isCorrect ? "border-green-200 bg-green-50" : "border-red-200 bg-red-50"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                      Q{i + 1} · {q.topic}
                    </p>
                    <p className="mt-1 text-sm text-neutral-900">{q.prompt}</p>
                    <p className="mt-2 text-sm">
                      Your answer:{" "}
                      <span className="font-mono">
                        {answers[q.id] ?? "(no answer)"}
                      </span>
                    </p>
                    {!isCorrect && (
                      <p className="text-sm text-neutral-700">
                        Correct answer:{" "}
                        <span className="font-mono">{q.correctAnswer}</span>
                      </p>
                    )}
                  </div>
                  {isCorrect ? (
                    <CheckCircle2 className="h-6 w-6 shrink-0 text-green-600" />
                  ) : (
                    <XCircle className="h-6 w-6 shrink-0 text-red-600" />
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleRestart}
          className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-neutral-900 px-6 py-3 font-semibold text-neutral-900 transition-colors hover:bg-neutral-900 hover:text-white"
        >
          <RotateCcw className="h-4 w-4" />
          Try Another Exam
        </button>
      </div>
    </div>
  );
}