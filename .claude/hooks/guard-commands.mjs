// PreToolUse guard for Bash and PowerShell: blocks a small set of destructive commands.
// This is pattern matching on the command text, not a shell parser or a security boundary.
// Exit 0 with no output: no objection. Exit 2: blocked; stderr carries the reason.
import { readFileSync } from "node:fs";

function block(reason) {
  process.stderr.write(`guard-commands: ${reason}\n`);
  process.exit(2);
}

// Splits a command line into simple commands, each a list of words. Quoted text stays
// inside one word, so a destructive phrase in a commit message or search is not a command.
function parse(command, powershell) {
  const escape = powershell ? "`" : "\\";
  const text = command.replaceAll(`${escape}\r\n`, " ").replaceAll(`${escape}\n`, " ");
  const separators = powershell ? ";&|\n\r(){}" : ";&|\n\r(){}`";
  const segments = [[]];
  let word = null;
  let quote = null;
  const endWord = () => {
    if (word !== null) segments.at(-1).push(word);
    word = null;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === escape && quote === '"' && text[i + 1] === '"') word += text[++i];
      else if (c === quote) quote = null;
      else word += c;
    } else if ((c === '"' || c === "'") && text.includes(c, i + 1)) {
      quote = c;
      word ??= "";
    } else if (c === "#" && word === null) {
      while (i + 1 < text.length && text[i + 1] !== "\n") i++;
    } else if (separators.includes(c)) {
      endWord();
      segments.push([]);
    } else if (/\s/.test(c)) {
      endWord();
    } else {
      word = (word ?? "") + c;
    }
  }
  endWord();
  return segments.filter((s) => s.length > 0);
}

const WRAPPERS = new Set(["sudo", "command", "env", "time", "xargs", "npx", "cmd", "then", "do", "else"]);

// True for a short-option cluster such as -rf that contains one of the letters.
const hasShort = (args, letters) =>
  args.some((a) => /^-[A-Za-z]+$/.test(a) && [...letters].some((l) => a.includes(l)));

// Drops leading options (and the values of those that take one).
function skipOptions(args, withValue) {
  let i = 0;
  while (i < args.length && args[i].startsWith("-")) i += withValue.includes(args[i]) ? 2 : 1;
  return args.slice(i);
}

function checkGit(args) {
  const [sub, ...rest] = skipOptions(args, ["-C", "-c", "--git-dir", "--work-tree", "--namespace"]);
  const has = (...flags) => rest.some((a) => flags.includes(a));
  if (sub === "reset" && has("--hard")) return "git reset --hard";
  if (sub === "clean" && (has("--force") || hasShort(rest, "f"))) return "git clean with force";
  if (
    sub === "push" &&
    (has("--delete", "--mirror", "--force") ||
      rest.some((a) => a.startsWith("--force-with-lease") || /^[+:]./.test(a)) ||
      hasShort(rest, "fd"))
  ) {
    return "git push that forces or deletes";
  }
  if (sub === "branch" && (hasShort(rest, "D") || (has("-d", "--delete") && has("-f", "--force")))) {
    return "git branch force delete";
  }
  if (sub === "stash" && (rest[0] === "drop" || rest[0] === "clear")) return "git stash drop/clear";
  if (sub === "filter-branch" || sub === "filter-repo") return "git history rewrite";
  const unstageOnly = sub === "restore" && has("--staged", "-S") && !has("--worktree", "-W");
  if ((sub === "checkout" || sub === "restore") && has(".") && !unstageOnly) {
    return "discarding all working tree changes";
  }
  return null;
}

function checkDelete(name, args, powershell) {
  if (name !== "rm" && args.some((a) => a.toLowerCase() === "/s")) return "recursive delete (/s)";
  const psRecurse = args.some((a) => /^-(r|re|rec|recu|recur|recurs|recurse)(:.*)?$/i.test(a));
  if (powershell || name === "remove-item" || name === "ri") {
    return psRecurse || args.some((a) => /^-(rf|fr)$/.test(a)) ? "recursive delete" : null;
  }
  if (name === "rm" && (args.includes("--recursive") || hasShort(args, "rR"))) return "recursive delete";
  return null;
}

function checkDocker(name, args) {
  let rest = skipOptions(args, ["--context", "-H", "--host", "-l", "--log-level", "--config"]);
  if (name === "docker") {
    if (rest[0] === "volume" && ["rm", "remove", "prune"].includes(rest[1])) return "Docker volume removal";
    if (rest[0] === "system" && rest[1] === "prune" && rest.includes("--volumes")) {
      return "Docker prune including volumes";
    }
    if (rest[0] !== "compose") return null;
    rest = rest.slice(1);
  }
  const down = rest.indexOf("down");
  const after = rest.slice(down + 1);
  if (down !== -1 && (after.includes("--volumes") || hasShort(after, "v"))) {
    return "Docker Compose down with volume removal";
  }
  return null;
}

function check(words, powershell) {
  let i = 0;
  while (
    i < words.length &&
    (WRAPPERS.has(words[i].toLowerCase()) || /^[A-Za-z_]\w*=/.test(words[i]) || /^(-|\/c$)/i.test(words[i]))
  ) {
    i++;
  }
  if (i >= words.length) return null;
  const name = words[i].split(/[\\/]/).pop().toLowerCase().replace(/\.exe$/, "");
  const args = words.slice(i + 1);
  if (name === "git") return checkGit(args);
  if (name === "docker" || name === "docker-compose") return checkDocker(name, args);
  if (name === "supabase" && args[0] === "stop" && args.includes("--no-backup")) {
    return "supabase stop --no-backup (deletes local data volumes)";
  }
  if (["rm", "rmdir", "rd", "del", "erase", "ri", "remove-item"].includes(name)) {
    return checkDelete(name, args, powershell);
  }
  return null;
}

try {
  const input = JSON.parse(readFileSync(0, "utf8"));
  const command = input?.tool_input?.command;
  if (typeof command !== "string") {
    block("blocked: the hook event has no command, so it cannot be checked.");
  }
  const powershell = input.tool_name === "PowerShell";
  for (const words of parse(command, powershell)) {
    const rule = check(words, powershell);
    if (rule) {
      block(
        `blocked: ${rule} is on the destructive command list. ` +
          "Do not work around this guard. Explain to the user why the operation is needed and let them decide.",
      );
    }
  }
} catch {
  block("blocked: the hook event could not be checked.");
}
