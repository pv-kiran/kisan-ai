// Command strings below are only passed to the guard as text. They are never executed.
import assert from "node:assert/strict";
import { test } from "node:test";
import { runHook } from "./run-hook.mjs";

const run = (tool_name, command) => runHook("guard-commands.mjs", { tool_name, tool_input: { command } });

const blocked = {
  Bash: [
    "git reset --hard",
    "git reset --hard HEAD~1",
    "git -C /c/project reset --hard",
    "git clean -fd",
    "git clean -xdf",
    "git clean --force",
    "git clean -fn", // dry run: intentional false positive
    "git push --force",
    "git push -uf origin main",
    "git push --force-with-lease origin main",
    "git push origin +main",
    "git push origin :old-branch",
    "git push --delete origin old",
    "git branch -D feature",
    "git branch --delete --force feature",
    "git stash drop",
    "git stash clear",
    "git filter-branch --all",
    "git filter-repo --path x",
    "git checkout .",
    "git checkout -- .",
    "git restore .",
    "rm -r build",
    "rm -rf node_modules",
    "rm -fR .next",
    "rm -v -r -f dist",
    "rm --recursive --force dist",
    "/bin/rm -rf dist",
    "sudo rm -rf /tmp/x",
    "FOO=1 rm -rf x",
    'rm -rf "C:\\Users\\Some Name\\project"',
    "cd app && rm -rf dist",
    "echo ok; git reset --hard",
    "true || git clean -f",
    "ls | xargs rm -rf",
    "echo $(rm -rf x)",
    "rm \\\n -rf x",
    "docker compose down -v",
    "docker compose -f infrastructure/compose.yml down --volumes",
    "docker-compose down -v",
    "docker volume rm data",
    "docker volume prune -f",
    "docker system prune -a --volumes",
    "supabase stop --no-backup",
    "npx supabase stop --no-backup",
    "cat <<EOF\ngit reset --hard\nEOF", // heredoc body: intentional false positive
  ],
  PowerShell: [
    "Remove-Item -Recurse -Force .\\dist",
    "Remove-Item .\\dist -rec",
    "Remove-Item -Path 'C:\\Some Dir' -Recurse:$true",
    "remove-item -r x",
    "ri -Recurse x",
    "rm -r -fo x",
    "rm -rf x",
    "rd /s /q C:\\temp\\x",
    "cmd /c rmdir /s /q x",
    "del /s *.log",
    "if ($true) { Remove-Item x -Recurse }",
    "git.exe reset --hard",
    "git status; git push -f",
    "docker compose down -v",
    "Remove-Item `\n -Recurse x",
  ],
};

const allowed = {
  Bash: [
    "git status",
    "git add -A",
    'git commit -m "docs: explain why git reset --hard is blocked"',
    'grep -rn "rm -rf" docs',
    "echo 'docker compose down -v'",
    "ls # rm -rf x",
    "git reset HEAD file.txt",
    "git reset --soft HEAD~1",
    "git clean -n",
    "git push",
    "git push -u origin phase/1a",
    "git branch -d merged",
    "git checkout -b feature",
    "git checkout main",
    "git restore --staged .",
    "git restore src/app/page.tsx",
    "git stash pop",
    "rm file.txt",
    "rm -f file.txt",
    "rmdir empty",
    "docker compose down",
    "docker compose up -d",
    "docker volume ls",
    "docker system prune",
    "docker run -v data:/data image",
    "supabase stop",
    "supabase db reset",
    "npm run build",
    "node --test",
  ],
  PowerShell: [
    "Get-ChildItem -Recurse",
    "Remove-Item file.txt",
    "Remove-Item file.txt -Force",
    "rm -Force file.txt",
    'git commit -m "remove -Recurse usage"',
    "Copy-Item -Recurse a b",
    "docker compose down",
    "npm test",
  ],
};

for (const [tool, commands] of Object.entries(blocked)) {
  for (const command of commands) {
    test(`${tool} blocks ${JSON.stringify(command)}`, () => {
      const result = run(tool, command);
      assert.equal(result.status, 2);
      assert.match(result.stderr, /guard-commands: blocked/);
      assert.equal(result.stdout, "");
    });
  }
}

for (const [tool, commands] of Object.entries(allowed)) {
  for (const command of commands) {
    test(`${tool} allows ${JSON.stringify(command)}`, () => {
      const result = run(tool, command);
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stdout + result.stderr, "");
    });
  }
}

test("does not echo the command", () => {
  const result = run("Bash", "rm -rf SECRET-MARKER");
  assert.doesNotMatch(result.stderr, /SECRET-MARKER/);
});

const malformed = {
  "empty input": "",
  "invalid JSON": "{not json SECRET-MARKER",
  "JSON null": "null",
  "no tool_input": { tool_name: "Bash" },
  "non-string command": { tool_name: "Bash", tool_input: { command: ["rm"] } },
};

for (const [label, event] of Object.entries(malformed)) {
  test(`fails closed on ${label}`, () => {
    const result = runHook("guard-commands.mjs", event);
    assert.equal(result.status, 2);
    assert.doesNotMatch(result.stderr, /SECRET-MARKER/);
  });
}
