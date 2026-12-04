import { reportError, track } from "@/lib/analytics";
import { fetchRepos } from "@/lib/api/github";
import { readThreadId, saveThreadId } from "@/lib/chatThread";
import { yearsSince } from "@/lib/format";

import type { ChatStart } from "./IrcChat";
import {
  ACCENT_NAMES,
  APPS,
  type Accent,
  type AppId,
  type PlaygroundActions,
  type TerminalData,
  type TerminalEntry,
} from "./types";

// ── Output ─────────────────────────────────────────────────────────────

export type LineKind = "input" | "text" | "muted" | "accent" | "error";

export type Line = {
  id: number;
  kind: LineKind;
  text: string;
  href?: string;
};

export type Printer = {
  text: (text: string) => void;
  muted: (text: string) => void;
  accent: (text: string) => void;
  error: (text: string) => void;
  link: (text: string, href: string) => void;
  blank: () => void;
};

export type CommandContext = {
  data: TerminalData;
  print: Printer;
  actions: PlaygroundActions;
  history: string[];
  clear: () => void;
  /** Switches the terminal to the chat program (`msg`) until the visitor quits it. */
  startChat: (start: ChatStart) => void;
  /** Switches the terminal to vim until the visitor gets out with :q. */
  startVim: (file?: string) => void;
};

type Command = {
  description: string;
  hidden?: boolean;
  run: (args: string[], context: CommandContext) => void | Promise<void>;
};

// ── Commands ───────────────────────────────────────────────────────────
// Listed in `help` in this order. Hidden ones are the easter eggs.

const COMMANDS: Record<string, Command> = {
  help: {
    description: "list the commands",
    run: (_args, { print, data }) => {
      const visible = Object.entries(COMMANDS).filter(([, command]) => !command.hidden);
      const custom = data.customCommands.filter((command) => !command.hidden);
      const width = Math.max(...visible.map(([name]) => name.length), ...custom.map((c) => c.command.length)) + 3;

      for (const [name, command] of visible) print.text(`  ${name.padEnd(width)}${command.description}`);
      for (const command of custom) print.text(`  ${command.command.padEnd(width)}…`);
      print.blank();
      print.muted("Some commands aren't listed. Try `ls -a`.");
    },
  },

  whoami: {
    description: "who is Robin?",
    run: (_args, { print, data }) => {
      if (data.name) print.accent(data.name);
      if (data.headline) print.text(data.headline);
      if (data.name || data.headline) print.blank();
      data.intro.forEach((paragraph) => print.text(paragraph));
    },
  },

  now: {
    description: "what Robin does right now",
    run: (_args, { print, data }) => {
      const current = data.work.find((job) => job.active) ?? data.work[0];
      if (!current) return print.muted("Taking a break. Probably out running.");
      print.text(`${current.title} at ${current.org} (${current.period})`);
      if (current.summary) print.muted(current.summary);
    },
  },

  ls: {
    description: "list files",
    run: (args, { print, data }) => {
      const showHidden = args.some((arg) => arg.startsWith("-") && arg.includes("a"));
      const target = args.find((arg) => !arg.startsWith("-"))?.replace(/\/$/, "");

      if (!target || target === "~" || target === ".") {
        const entries = ["projects/", "experience/", "education/", "links.txt", "cv.pdf"];
        if (showHidden) entries.unshift(".", "..", ".secrets");
        return print.text(entries.join("  "));
      }

      const folder = getFolder(target, data);
      if (!folder) return print.error(`ls: cannot access '${target}': No such file or directory`);
      listEntries(folder, print);
    },
  },

  cat: {
    description: "read a file, e.g. `cat projects/dronekth`",
    run: (args, context) => {
      const { print, data } = context;
      const target = args[0];
      if (!target) return print.error("cat: missing file name. Try `ls`.");

      if (target === "links.txt") {
        data.links.forEach((link) => print.link(`${link.label.padEnd(10)}${link.url}`, link.url));
        if (data.email) print.link(`${"Email".padEnd(10)}${data.email}`, `mailto:${data.email}`);
        if (data.links.length === 0 && !data.email) print.muted("(empty)");
        return;
      }
      if (target === "cv.pdf") return print.error("cat: cv.pdf: binary file. Try `cv` instead.");
      if (target === ".secrets") return printSecrets(context);

      const entry = findEntry(target, data);
      if (!entry) return print.error(`cat: ${target}: No such file or directory`);
      printEntry(entry, print);
    },
  },

  projects: {
    description: "selected work",
    run: (_args, { print, data }) => listEntries(data.projects, print, true),
  },

  experience: {
    description: "where Robin has worked",
    run: (_args, { print, data }) => listEntries(data.work, print, true),
  },

  repos: {
    description: "latest public repositories on GitHub",
    run: async (_args, { print }) => {
      print.muted("Fetching from GitHub…");
      try {
        const repos = await fetchRepos();
        repos.slice(0, 8).forEach((repo) => {
          print.link(repo.name, repo.html_url);
          if (repo.description) print.muted(`  ${repo.description}`);
          const languages = topLanguages(repo.languages ?? {});
          if (languages) print.muted(`  ${languages}`);
        });
        print.muted("All of them, with search: `open repos`.");
      } catch (error) {
        reportError(error, "repos_terminal");
        print.error("repos: GitHub didn't answer. Try again in a minute.");
      }
    },
  },

  open: {
    description: "open an app or a link, e.g. `open projects` or `open github`",
    run: (args, { print, data, actions }) => {
      const target = args[0]?.toLowerCase();
      if (!target) return print.error("open: what should I open? Try `open projects` or `open github`.");

      const app = toApp(target);
      if (app) return actions.openApp(app);

      const link =
        data.links.find((item) => item.label.toLowerCase() === target)?.url ??
        (target === "cv" && data.cvUrl ? `${data.cvUrl}?via=terminal` : undefined) ??
        (target === "email" && data.email ? `mailto:${data.email}` : undefined) ??
        findEntry(target, data)?.links[0]?.url;

      if (!link) return print.error(`open: nothing called '${target}'`);
      print.muted(`Opening ${link}`);
      window.open(link, "_blank", "noopener,noreferrer");
    },
  },

  cv: {
    description: "download Robin's CV",
    run: (_args, { print, data }) => {
      if (!data.cvUrl) return print.error("cv: no CV has been added yet.");
      print.link("Opening the CV…", data.cvUrl);
      // The API counts the download and reads where it came from.
      window.open(`${data.cvUrl}?via=terminal`, "_blank", "noopener,noreferrer");
    },
  },

  contact: {
    description: "how to reach Robin",
    run: (_args, { print, data }) => {
      if (data.email) print.link(data.email, `mailto:${data.email}`);
      print.muted("Type `msg <your message>` to chat right here. It goes straight to Robin on Discord.");
    },
  },

  msg: {
    description: "chat with Robin (IRC style); `msg hi!` also sends right away",
    run: (args, { startChat }) => startChat({ send: args.join(" ") || undefined }),
  },

  login: {
    description: "continue a conversation with your login ID",
    run: (args, { startChat }) => startChat({ login: args[0] ?? "" }),
  },

  logout: {
    description: "leave the conversation on this device",
    run: (_args, { print }) => {
      if (!readThreadId()) return print.muted("You're not in a conversation.");
      saveThreadId("", "terminal");
      print.text("Left the conversation. Your login ID still works with `login <id>`.");
    },
  },

  neofetch: {
    description: "system information",
    run: (_args, { print, data, actions }) => printNeofetch(data, actions.accent, print),
  },

  theme: {
    description: "change the accent colour, e.g. `theme green`",
    run: (args, { print, actions }) => {
      const choice = args[0] as Accent | undefined;
      if (!choice) return print.text(`Current accent: ${actions.accent}. Options: ${ACCENT_NAMES.join(", ")}`);
      if (!ACCENT_NAMES.includes(choice)) return print.error(`theme: unknown accent '${choice}'`);
      actions.setAccent(choice);
      print.accent(`Theme set to ${choice}.`);
    },
  },

  history: {
    description: "commands you've run",
    run: (_args, { print, history }) =>
      history.forEach((entry, index) => print.text(`${String(index + 1).padStart(4)}  ${entry}`)),
  },

  echo: {
    description: "print text",
    run: (args, { print }) => print.text(args.join(" ")),
  },

  date: {
    description: "today's date",
    run: (_args, { print }) => print.text(new Date().toString()),
  },

  clear: {
    description: "clear the screen",
    run: (_args, { clear }) => clear(),
  },

  exit: {
    description: "close the terminal",
    run: (_args, { actions }) => actions.closeTerminal(),
  },

  // ── Easter eggs ──────────────────────────────────────────────────────

  sudo: {
    description: "",
    hidden: true,
    run: (args, { print, data }) => {
      if (args.join(" ").toLowerCase() === "hire robin") {
        print.muted("[sudo] password for visitor: ********");
        track("easter_egg_found", { egg: "sudo-hire" });
        if (!data.email) return print.accent("Permission granted. Type `msg` to tell Robin.");
        print.accent("Permission granted. Opening an email to Robin…");
        window.location.href = `mailto:${data.email}?subject=${encodeURIComponent("Let's work together")}`;
        return;
      }
      print.error("visitor is not in the sudoers file. This incident will be reported.");
    },
  },

  rm: {
    description: "",
    hidden: true,
    run: (args, { print, actions }) => {
      const flags = args.filter((arg) => arg.startsWith("-")).join("");
      const targets = args.filter((arg) => !arg.startsWith("-"));
      if (flags.includes("r") && targets.some((target) => ["/", "/*", "~", "*"].includes(target))) {
        return actions.crash();
      }
      print.error("rm: permission denied. This portfolio is read-only.");
    },
  },

  play: {
    description: "play UAV Courier, a drone game",
    run: (_args, { print, actions }) => {
      print.accent("Launching the Fire Inspector UAV (KTH, 2017)…");
      print.muted("Built to survive heat and find its way indoors. Today it delivers packages.");
      actions.launchDrone();
    },
  },

  fly: {
    description: "",
    hidden: true,
    run: (args, context) => COMMANDS.play.run(args, context),
  },

  cruise: {
    description: "",
    hidden: true,
    run: (_args, { print, actions }) => {
      const on = actions.toggleCruise();
      if (!on) return print.muted("Cruise control off.");
      const touch = window.matchMedia("(pointer: coarse)").matches;
      print.accent(`Cruise control on. ${touch ? "Drag your finger across the screen." : "Move your mouse."}`);
      print.muted("Each car follows the one in front of it: the predecessor-following topology from Robin's thesis.");
    },
  },

  vim: {
    description: "",
    hidden: true,
    run: (args, { startVim }) => startVim(args[0]),
  },

  vi: {
    description: "",
    hidden: true,
    run: (args, { startVim }) => startVim(args[0]),
  },

  ":q": {
    description: "",
    hidden: true,
    run: (_args, { print }) => print.muted("You're not in vim. The reflex is strong, though."),
  },

  cd: {
    description: "",
    hidden: true,
    run: (args, { print, actions }) => {
      const target = (args[0] ?? "").replace(/\/$/, "").toLowerCase();
      if (!target || target === "~") return;
      const app = toApp(target);
      if (!app) return print.error(`cd: ${target}: No such file or directory`);
      actions.openApp(app);
    },
  },

  poweroff: {
    description: "",
    hidden: true,
    run: (_args, { actions }) => actions.crash(),
  },

  konami: {
    description: "",
    hidden: true,
    run: (_args, { print }) => print.muted("↑ ↑ ↓ ↓ ← → ← → B A. Try it on the page, not in here."),
  },

  // Robin builds AI agents and the evals that test them; these two play on that.
  // Everything personal comes from Prismic: the current job and its skills.
  eval: {
    description: "",
    hidden: true,
    run: async (args, { print, data }) => {
      if ((args[0] ?? "").toLowerCase() !== "robin") return print.error("usage: eval robin");
      track("easter_egg_found", { egg: "eval" });
      const job = currentJob(data);
      const evals: [string, number][] = [
        ...(job?.skills ?? []).slice(0, 4).map((skill): [string, number] => [snakeCase(skill), steadyScore(skill)]),
        ["coffee_dependency", 1],
        ["mornings", 0.41],
      ];
      print.accent(`Running ${evals.length} evals on ${snakeCase(data.name.split(" ")[0] || "robin")}-v${new Date().getFullYear()}…`);
      for (const [name, score] of evals) {
        await pause(260);
        const row = `${name.padEnd(26)} ${score.toFixed(2)}`;
        if (score >= 0.5) print.text(`✓ ${row}`);
        else print.error(`✗ ${row}  (flaky)`);
      }
      print.blank();
      print.text(`${evals.length - 1}/${evals.length} passed · p95 latency: one coffee`);
      if (job) print.muted(`Robin builds evals like these for AI agents at ${job.org}. \`open experience\` for more.`);
    },
  },

  agent: {
    description: "",
    hidden: true,
    run: async (args, { print, data }) => {
      track("easter_egg_found", { egg: "agent" });
      const task = args.join(" ") || "find robin a job";
      const job = currentJob(data);
      const firstName = data.name.split(" ")[0] || "Robin";
      const hiring = /job|hire|hiring|role|recruit/i.test(task);
      const spans: [string, string, string][] = [
        ["think", `"${task}"? Start with the résumé`, "112 ms"],
        ["tool", `open_resume() → ${data.work.length} roles, ${data.education.length} degrees`, "84 ms"],
        ["tool", `search(skills="agents") → ${job ? `${job.title} at ${job.org}` : "a match"}`, "296 ms"],
        ["eval", "judge(candidate) → 0.97, guardrails passed", "418 ms"],
        ["answer", hiring ? `"Hire ${firstName}."` : `"Ask ${firstName}: msg <your question>"`, "1,204 tokens"],
      ];
      print.accent(`▸ trace ${traceId()} · ${spans.length} spans`);
      for (const [index, [kind, detail, cost]] of spans.entries()) {
        await pause(index === 0 ? 300 : 520);
        print.text(`  ${index === spans.length - 1 ? "└" : "├"} ${kind.padEnd(7)}${detail}  ${cost}`);
      }
      print.blank();
      print.muted("Traced the way Robin traces agents in Langfuse.");
      if (hiring && data.cvUrl) print.link("→ The CV, as the agent suggests", data.cvUrl);
    },
  },
};

const APP_ALIASES: Record<string, AppId> = {
  work: "projects",
  files: "projects",
  education: "experience",
  resume: "experience",
  chat: "messages",
  "..": "about",
};

function toApp(name: string): AppId | null {
  const app = APP_ALIASES[name] ?? name;
  return (APPS as readonly string[]).includes(app) ? (app as AppId) : null;
}

const ALIASES: Record<string, string> = {
  reboot: "poweroff",
  shutdown: "poweroff",
  about: "whoami",
  "?": "help",
  quit: "exit",
  vi: "vim",
  nano: "vim",
  ":q!": ":q",
  ":wq": ":q",
  ":x": ":q",
  email: "contact",
  reply: "msg",
  inbox: "msg",
  irc: "msg",
  messages: "msg",
  work: "projects",
  jobs: "experience",
};

// ── Running a line ─────────────────────────────────────────────────────

export async function runCommand(line: string, context: CommandContext): Promise<void> {
  const [rawName, ...args] = line.trim().split(/\s+/);
  const name = rawName.toLowerCase();
  const resolved = ALIASES[name] ?? name;
  const command = COMMANDS[resolved];
  const custom = context.data.customCommands.find((item) => item.command === name);

  track("terminal_command", { command: resolved, known: Boolean(command || custom) });

  if (command) return command.run(args, context);
  if (custom) {
    custom.lines.forEach((text) => context.print.text(text));
    if (custom.hidden) track("easter_egg_found", { egg: `custom-${custom.command}` });
    return;
  }

  context.print.error(`command not found: ${rawName}. Type \`help\` to see what you can do.`);
}

/** Completes the word being typed: a command name first, then file names. */
export function complete(input: string, data: TerminalData): string[] {
  const parts = input.split(/\s+/);

  if (parts.length === 1) {
    const names = [
      ...Object.entries(COMMANDS)
        .filter(([, command]) => !command.hidden)
        .map(([name]) => name),
      ...data.customCommands.filter((command) => !command.hidden).map((command) => command.command),
    ];
    return names.filter((name) => name.startsWith(parts[0].toLowerCase()));
  }

  const word = parts[parts.length - 1];
  const files = [
    "projects/",
    "experience/",
    "education/",
    "links.txt",
    "cv.pdf",
    ...data.projects.map((entry) => `projects/${entry.id}`),
    ...data.work.map((entry) => `experience/${entry.id}`),
    ...data.education.map((entry) => `education/${entry.id}`),
    ...data.links.map((link) => link.label.toLowerCase()),
  ];
  return files.filter((file) => file.startsWith(word));
}

// ── Helpers ────────────────────────────────────────────────────────────

/** "Python 62% · TypeScript 30% · Dockerfile 8%", top three only. */
function topLanguages(languages: Record<string, number>): string {
  const total = Object.values(languages).reduce((sum, bytes) => sum + bytes, 0);
  if (total === 0) return "";
  return Object.entries(languages)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 3)
    .map(([name, bytes]) => `${name} ${Math.max(1, Math.round((bytes / total) * 100))}%`)
    .join(" · ");
}

function getFolder(name: string, data: TerminalData): TerminalEntry[] | null {
  if (name === "projects") return data.projects;
  if (name === "experience") return data.work;
  if (name === "education") return data.education;
  return null;
}

function findEntry(path: string, data: TerminalData): TerminalEntry | undefined {
  const id = path.replace(/^(projects|experience|education)\//, "").replace(/\.md$/, "");
  return [...data.projects, ...data.work, ...data.education].find((entry) => entry.id === id);
}

function listEntries(entries: TerminalEntry[], print: Printer, withSummary = false) {
  const width = Math.max(...entries.map((entry) => entry.id.length), 0) + 3;
  for (const entry of entries) {
    const label = entry.org ? `${entry.title} · ${entry.org}` : entry.title;
    print.text(`  ${entry.id.padEnd(width)}${entry.period.padEnd(14)}${label}`);
    if (withSummary && entry.summary) print.muted(`  ${"".padEnd(width)}${entry.summary}`);
  }
  print.muted("Read one with `cat <name>`.");
}

function printEntry(entry: TerminalEntry, print: Printer) {
  print.accent(entry.org ? `${entry.title} · ${entry.org}` : entry.title);
  print.muted(entry.period);
  print.blank();
  entry.text.forEach((paragraph) => print.text(paragraph));
  if (entry.skills.length > 0) {
    print.blank();
    print.muted(entry.skills.join(" · "));
  }
  entry.links.forEach((link) => print.link(`→ ${link.label}`, link.url));
}

// ── Helpers for the AI easter eggs ─────────────────────────────────────

function currentJob(data: TerminalData): TerminalEntry | undefined {
  return data.work.find((entry) => entry.active) ?? data.work[0];
}

function pause(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/** "Agentic AI" → "agentic_ai", as an eval or model name. */
function snakeCase(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
}

/** A score between 0.90 and 0.99 that stays the same for the same skill. */
function steadyScore(text: string) {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return 0.9 + (hash % 10) / 100;
}

function traceId() {
  return Math.floor(Math.random() * 0xffff)
    .toString(16)
    .padStart(4, "0");
}

function printSecrets({ print }: CommandContext) {
  track("easter_egg_found", { egg: "secrets" });
  print.accent("You found the secrets file. Things to try:");
  print.text("  play                UAV Courier, a drone game");
  print.text("  cruise              cruise control for your cursor");
  print.text("  sudo hire robin     you know what this does");
  print.text("  eval robin          run the test suite");
  print.text("  agent find robin a job");
  print.text("                      watch an AI agent work");
  print.text("  vim                 good luck");
  print.text("  rm -rf /            please don't");
  print.text("  ↑↑↓↓←→←→BA          on the page, not in here");
}

const DRONE_ART = [
  " ___           ___ ",
  "(_o_)--.___.--(_o_)",
  "       |o o|       ",
  "       | ‿ |       ",
  " ___  '-----'  ___ ",
  "(_o_)--'   '--(_o_)",
];

function printNeofetch(data: TerminalData, accent: Accent, print: Printer) {
  const current = data.work.find((job) => job.active) ?? data.work[0];
  const years = yearsSince(data.firstJobStart);
  const info = [
    `visitor@romori.dev`,
    `------------------`,
    ...(data.name ? [`Name:     ${data.name}`] : []),
    `Kernel:   ${data.education[0]?.title ?? "curiosity"}`,
    `Host:     ${current ? `${current.title} @ ${current.org}` : "between jobs"}`,
    `Uptime:   ${years !== null ? `${years} years in tech` : "a while"}`,
    `Packages: ${current?.skills.slice(0, 5).join(", ") || "coffee"}`,
    ...(data.location ? [`Location: ${data.location}`] : []),
    `Shell:    romori-sh`,
    `DE:       GNOME, in a browser tab`,
    `Theme:    Adwaita-dark (${accent})`,
  ];
  const rows = Math.max(DRONE_ART.length, info.length);
  for (let index = 0; index < rows; index += 1) {
    const art = (DRONE_ART[index] ?? "").padEnd(DRONE_ART[0].length + 3);
    const text = info[index] ?? "";
    if (index === 0) print.accent(`${art}${text}`);
    else print.text(`${art}${text}`);
  }
}
