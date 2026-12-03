import { track } from "@/lib/analytics";
import { getLoginId, getMessages, loginToThread, sendMessage, startThread } from "@/lib/api/discord";
import { fetchRepos } from "@/lib/api/github";
import {
  EMAIL_PATTERN,
  isFromVisitor,
  MESSAGE_MAX,
  MESSAGE_MIN,
  NAME_MIN,
  readThreadId,
  saveThreadId,
  sortByTime,
  timeAgo,
  visitMeta,
} from "@/lib/chatThread";
import { yearsSince } from "@/lib/format";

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
  /**
   * Asks the visitor a question and waits for the answer. Resolves to null
   * if they press Ctrl+C. Answers don't go into the command history.
   */
  prompt: (question: string) => Promise<string | null>;
  /** Starts printing Robin's replies to this thread as they arrive. */
  watchReplies: (threadId: string) => void;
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
      print.accent(data.name);
      print.text(data.headline);
      print.blank();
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
        return print.link(`${"Email".padEnd(10)}${data.email}`, `mailto:${data.email}`);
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
        });
      } catch {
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
        (target === "cv" ? data.cvUrl : undefined) ??
        (target === "email" ? `mailto:${data.email}` : undefined) ??
        findEntry(target, data)?.links[0]?.url;

      if (!link) return print.error(`open: nothing called '${target}'`);
      print.muted(`Opening ${link}`);
      window.open(link, "_blank", "noopener,noreferrer");
    },
  },

  cv: {
    description: "download Robin's CV",
    run: (_args, { print, data }) => {
      print.link("Opening the CV…", data.cvUrl);
      track("cv_downloaded", { via: "terminal" });
      window.open(data.cvUrl, "_blank", "noopener,noreferrer");
    },
  },

  contact: {
    description: "how to reach Robin",
    run: (_args, { print, data }) => {
      print.link(data.email, `mailto:${data.email}`);
      print.muted("Or type `msg <your message>` right here. It goes straight to Robin on Discord.");
    },
  },

  msg: {
    description: "send Robin a message, e.g. `msg hi!`",
    run: (args, context) => sendChatMessage(args.join(" "), context),
  },

  inbox: {
    description: "read your conversation with Robin",
    run: (_args, context) => printConversation(context),
  },

  login: {
    description: "continue a conversation with your login ID",
    run: (args, context) => loginToConversation(args[0], context),
  },

  logout: {
    description: "leave the conversation on this device",
    run: (_args, { print }) => {
      if (!readThreadId()) return print.muted("You're not in a conversation.");
      saveThreadId("");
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
        print.accent("Permission granted. Opening an email to Robin…");
        track("easter_egg_found", { egg: "sudo-hire" });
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

  fly: {
    description: "",
    hidden: true,
    run: (_args, { print, actions }) => {
      actions.launchDrone();
      print.accent("Launching the Fire Inspector UAV (KTH, 2017)…");
      print.muted("Built to survive heat and find its way indoors. This one only survives CSS.");
    },
  },

  cruise: {
    description: "",
    hidden: true,
    run: (_args, { print, actions }) => {
      const on = actions.toggleCruise();
      if (!on) return print.muted("Cruise control off.");
      print.accent("Cruise control on. Move your mouse.");
      print.muted("Each car follows the one in front of it: the predecessor-following topology from Robin's thesis.");
    },
  },

  vim: {
    description: "",
    hidden: true,
    run: (_args, { print }) => {
      print.text("~");
      print.text("~                 VIM - Vi IMproved");
      print.text("~");
      print.text("~        You are now stuck in vim. Type :q to escape.");
      print.text("~");
    },
  },

  ":q": {
    description: "",
    hidden: true,
    run: (_args, { print }) => {
      print.accent("You escaped vim. Not everyone does.");
      track("easter_egg_found", { egg: "vim" });
    },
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
  messages: "inbox",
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

// ── Messages ───────────────────────────────────────────────────────────
// The terminal side of the chat. It uses the same thread as the Messages app.

const CANCELLED = "Cancelled. Nothing was sent.";

/**
 * Sends a message. Without a conversation yet, it first asks for the
 * visitor's name and email, then starts one and shows the login ID.
 */
async function sendChatMessage(text: string, context: CommandContext) {
  const { print } = context;
  const threadId = readThreadId();

  if (!threadId) {
    print.muted("Starting a conversation with Robin. It goes straight to Discord. Ctrl+C cancels.");
    // A message typed after `msg` is checked first; otherwise it's asked for last.
    let message = text ? await askMessage(text, context) : "";
    if (message === null) return print.muted(CANCELLED);
    const name = await ask(context, "Your name:", (value) =>
      value.length >= NAME_MIN ? null : `Please enter at least ${NAME_MIN} characters.`,
    );
    if (name === null) return print.muted(CANCELLED);
    const email = await ask(context, "Your email:", (value) =>
      EMAIL_PATTERN.test(value) ? null : "That doesn't look like an email address.",
    );
    if (email === null) return print.muted(CANCELLED);
    if (!message) message = await askMessage("", context);
    if (message === null) return print.muted(CANCELLED);

    print.muted("Sending…");
    try {
      const thread = await startThread({ name, email, message, phone: "", meta: JSON.stringify(visitMeta()) });
      saveThreadId(thread.id);
      track("chat_started", {});
      print.accent("Sent. Robin gets it on Discord, and replies show up here.");
      const loginId = await getLoginId(thread.id).catch(() => null);
      if (loginId) {
        print.text(`Your login ID: ${loginId}`);
        print.muted("Save it to continue on another device with `login <id>`. Read the conversation with `inbox`.");
      }
      context.watchReplies(thread.id);
    } catch {
      printChatError(context);
    }
    return;
  }

  const message = await askMessage(text, context);
  if (message === null) return print.muted(CANCELLED);
  try {
    await sendMessage(threadId, message);
    track("chat_message_sent", {});
    print.accent("Sent ✓");
    context.watchReplies(threadId);
  } catch {
    printChatError(context);
  }
}

async function printConversation(context: CommandContext) {
  const { print } = context;
  const threadId = readThreadId();
  if (!threadId) return print.muted("No conversation yet. Start one with `msg <your message>`, or `login <id>`.");

  try {
    const messages = sortByTime(await getMessages(threadId));
    if (messages.length === 0) return print.muted("No messages yet.");
    for (const message of messages) {
      const who = isFromVisitor(message) ? "You" : "Robin";
      const line = `${who.padEnd(6)}${message.content}`;
      if (isFromVisitor(message)) print.text(line);
      else print.accent(line);
      print.muted(`      ${timeAgo(message.timestamp)}`);
    }
    context.watchReplies(threadId);
  } catch {
    printChatError(context);
  }
}

async function loginToConversation(loginId: string | undefined, context: CommandContext) {
  const { print } = context;
  const id = loginId ?? (await ask(context, "Login ID:", (value) => (value ? null : "Please enter your login ID.")));
  if (id === null) return print.muted("Cancelled.");

  try {
    const threadId = await loginToThread(id);
    saveThreadId(threadId);
    print.accent("Logged in. Here's your conversation:");
    await printConversation(context);
  } catch {
    print.error("login: that login ID didn't work. Check it and try again.");
  }
}

/** Uses the text typed after `msg`, or asks for it; checks the length either way. */
async function askMessage(text: string, context: CommandContext): Promise<string | null> {
  const check = (value: string) =>
    value.length < MESSAGE_MIN
      ? `Please write at least ${MESSAGE_MIN} characters.`
      : value.length > MESSAGE_MAX
        ? `Please keep it under ${MESSAGE_MAX} characters (yours is ${value.length}).`
        : null;

  const problem = text ? check(text.trim()) : null;
  if (text && !problem) return text.trim();
  if (problem) context.print.error(problem);
  return ask(context, "Message:", check);
}

/** Asks until the answer passes the check. Null means the visitor cancelled. */
async function ask(
  context: CommandContext,
  question: string,
  check: (value: string) => string | null,
): Promise<string | null> {
  for (;;) {
    const answer = await context.prompt(question);
    if (answer === null) return null;
    const value = answer.trim();
    const problem = check(value);
    if (!problem) return value;
    context.print.error(problem);
  }
}

function printChatError({ print, data }: CommandContext) {
  print.error("Couldn't reach the message service. Try again in a minute, or email Robin:");
  print.link(data.email, `mailto:${data.email}`);
}

// ── Helpers ────────────────────────────────────────────────────────────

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

function printSecrets({ print }: CommandContext) {
  track("easter_egg_found", { egg: "secrets" });
  print.accent("You found the secrets file. Things to try:");
  print.text("  fly                 launch a drone");
  print.text("  cruise              cruise control for your cursor");
  print.text("  sudo hire robin     you know what this does");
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
    `Name:     ${data.name}`,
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
