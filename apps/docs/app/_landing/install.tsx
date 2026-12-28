"use client";
import Link from "next/link";
import { useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { CopyButton } from "./copy-button";
import { starts, type Start } from "./ask";
import { clean, plain, troubleWith, widthOf } from "./install-address";
import { stepsFor, type Step } from "./install-steps";
import { agents, Mark } from "./mark";
import "./start.css";

/** What is copied, with what the reader typed marked in it: where what they typed ended up. */
function Text({ step }: { step: Step }) {
  return (
    <pre className="font-mono text-[14px] leading-[1.75] [overflow-wrap:anywhere] whitespace-pre-wrap sm:text-[16px]">
      {step.typed ? (
        <>
          {step.typed[0]}
          <mark className="rounded-[4px] bg-pick box-decoration-clone px-1.5 py-0.5 text-on-pick">
            {step.typed[1]}
          </mark>
          {step.typed[2]}
        </>
      ) : (
        step.text
      )}
    </pre>
  );
}

/**
 * The start: what they want to make, the agent, and what to copy. What they start from is the one
 * large thing, a sign across the whole width. It comes down to a calm size while it is typed.
 * Nothing has to be typed: without it, what is copied has the agent ask.
 */
export function Install() {
  const [start, setStart] = useState<Start>(starts[0] as Start);
  /** What was typed for each, so that looking at another one loses nothing. */
  const [typed, setTyped] = useState<Partial<Record<Start["id"], string>>>({});
  const [agent, setAgent] = useState<string>(agents[0].name);
  const id = useId();
  const tabs = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const own = typed[start.id] ?? "";
  const isPage = start.id === "page";
  const trouble = isPage ? troubleWith(own) : null;
  const shown = own || start.example;
  const steps = stepsFor(agent, start, own.trim());

  const onKey = (e: KeyboardEvent) => {
    const at = agents.findIndex((a) => a.name === agent);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: agents.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const i = (to + agents.length) % agents.length;
    const next = agents[i];
    if (!next) return;
    setAgent(next.name);
    tabs.current?.querySelectorAll<HTMLElement>("[role=tab]")[i]?.focus();
  };

  return (
    <section
      id="start"
      aria-labelledby={`${id}-title`}
      className="start scroll-mt-0 bg-accent text-on-accent [--focus:var(--on-accent)]"
    >
      <div className="mx-auto max-w-[1264px] px-4 py-24 sm:px-8 sm:py-36">
        <div className="start-row">
          <h2 id={`${id}-title`} className="text-[18px] font-bold">
            What do you want to make?
          </h2>
          <div role="group" aria-labelledby={`${id}-title`} className="start-from">
            {starts.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={s.id === start.id}
                onClick={() => {
                  setStart(s);
                }}
              >
                {s.name}
              </button>
            ))}
          </div>
          <p id={`${id}-help`} aria-live="polite" className="start-help text-pretty">
            {trouble === "local" ? (
              <>
                That page is only on your computer.{" "}
                <Link href="/docs/setup#localhost" className="underline underline-offset-4">
                  Allow local addresses
                </Link>{" "}
                first.
              </>
            ) : trouble === "unfinished" ? (
              "Not a whole address yet. It needs an ending, like .com."
            ) : (
              <span className="opacity-70">{start.help}</span>
            )}
          </p>
        </div>

        <div className="sign" style={{ "--wide": widthOf(Array.from(shown)) } as CSSProperties}>
          <label>
            <span className="sr-only">{start.field}</span>
            <input
              key={start.id}
              value={own}
              onChange={(e) => {
                const now = (isPage ? clean : plain)(e.target.value);
                setTyped((was) => ({ ...was, [start.id]: now }));
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") panel.current?.querySelector("button")?.focus();
              }}
              placeholder={start.example}
              aria-describedby={`${id}-help`}
              inputMode={isPage ? "url" : "text"}
              autoComplete={isPage ? "url" : "off"}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
          </label>
        </div>

        <div className="start-row">
          <div
            ref={tabs}
            role="tablist"
            aria-label="Your agent"
            aria-orientation="vertical"
            onKeyDown={onKey}
            className="start-agents"
          >
            {agents.map((a) => {
              const on = a.name === agent;
              return (
                <button
                  key={a.name}
                  type="button"
                  role="tab"
                  id={`${id}-${a.mark}`}
                  aria-selected={on}
                  aria-controls={`${id}-panel`}
                  tabIndex={on ? 0 : -1}
                  onClick={() => {
                    setAgent(a.name);
                  }}
                >
                  <Mark src={a.mark} className="size-[0.86em] shrink-0 !bg-current" />
                  {a.name}
                </button>
              );
            })}
          </div>
          <div>
            <div
              ref={panel}
              role="tabpanel"
              id={`${id}-panel`}
              aria-labelledby={`${id}-${agents.find((a) => a.name === agent)?.mark ?? ""}`}
              className="flex flex-col gap-10"
            >
              {steps.map((s, i) => (
                <div key={`${agent} ${s.where}`} className="start-step">
                  <div className="min-w-0">
                    <p className="mb-3 text-small opacity-70">
                      {steps.length > 1 && `${String(i + 1)}. `}
                      {s.where}
                    </p>
                    <Text step={s} />
                  </div>
                  <CopyButton
                    text={s.text}
                    label={steps.length > 1 ? s.copy : "Copy"}
                    variant={i === steps.length - 1 ? "ink" : "line"}
                  />
                </div>
              ))}
            </div>
            <p className="mt-12 text-small text-pretty">
              <span className="opacity-70">
                Setting up downloads a browser to render with (140 MB). Needs Node 22.6.{" "}
              </span>
              <Link href="/docs/setup" className="hit underline underline-offset-4">
                Use another agent
              </Link>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
