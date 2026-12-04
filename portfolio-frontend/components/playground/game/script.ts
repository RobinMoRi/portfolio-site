import type { AppId } from "../types";

/**
 * What the dispatcher asks for. Each order is a prompt, and the visitor works
 * out which app it belongs to, like an agent picking which tool to call.
 */
export const ORDERS: { app: AppId; prompt: string }[] = [
  { app: "about", prompt: "Someone wants to know who Robin is." },
  { app: "about", prompt: "A recruiter wants Robin's CV." },
  { app: "experience", prompt: "A hiring manager asks for Robin's work history." },
  { app: "experience", prompt: "Which degrees does Robin have?" },
  { app: "experience", prompt: "What does Robin do at work these days?" },
  { app: "projects", prompt: "Show me something Robin built." },
  { app: "projects", prompt: "Did Robin ever build a drone?" },
  { app: "repos", prompt: "A developer wants to read Robin's code." },
  { app: "repos", prompt: "Which languages does Robin write in on GitHub?" },
  { app: "terminal", prompt: "Someone wants to run `sudo hire robin`." },
  { app: "terminal", prompt: "A visitor wants a shell." },
  { app: "messages", prompt: "Someone wants to say hi to Robin." },
  { app: "messages", prompt: "A recruiter wants to send Robin a message." },
  { app: "settings", prompt: "A visitor wants a different accent colour." },
];

/** The pop-ups the drone has to dodge. */
export const POPUPS: { title: string; body: string }[] = [
  { title: "Software Updates", body: "14 updates available" },
  { title: "Context window full", body: "Summarising conversation…" },
  { title: "Rate this portfolio", body: "★★★★★ ★★★★☆ ★★★☆☆" },
  { title: "Low Disk Space", body: "/home/robin/ego is 98% full" },
  { title: "Rate limit reached", body: "Try again in 42 seconds" },
  { title: "Meeting in 5 minutes", body: "Standup · Daily" },
  { title: "Accept cookies?", body: "Just kidding, there are none" },
  { title: "Model deprecated", body: "Please migrate to v2" },
];
