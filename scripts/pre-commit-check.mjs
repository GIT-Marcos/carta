import { execSync, spawnSync } from "node:child_process";

const WORKSPACE_MAP = [
  [/^apps\/admin\//, "@carta/admin"],
  [/^apps\/demo-site\//, "@carta/demo-site"],
  [/^apps\/landing\//, "@carta/landing"],
  [/^packages\/core\//, "@carta/core"],
  [/^packages\/ui\//, "@carta/ui"],
  [/^ops\//, "@carta/ops"],
];

const ROOT_TRIGGERS = [/^package\.json$/, /^package-lock\.json$/, /^tsconfig.*\.json$/];

const ALL_WORKSPACES = WORKSPACE_MAP.map(([, workspace]) => workspace);

function stagedFiles() {
  const out = execSync("git diff --cached --name-status -z --diff-filter=ACMRD", {
    encoding: "utf8",
  });
  const parts = out.split("\0");
  const files = [];
  for (let i = 0; i < parts.length; i++) {
    const status = parts[i];
    if (!status) continue;
    if (status.startsWith("R") || status.startsWith("C")) {
      files.push(parts[++i], parts[++i]);
    } else {
      files.push(parts[++i]);
    }
  }
  return files;
}

function affectedWorkspaces(files) {
  const workspaces = new Set();
  for (const file of files) {
    const path = file.replaceAll("\\", "/");
    if (ROOT_TRIGGERS.some((re) => re.test(path))) return ALL_WORKSPACES;
    for (const [re, workspace] of WORKSPACE_MAP) {
      if (re.test(path)) workspaces.add(workspace);
    }
  }
  return [...workspaces];
}

// Workspaces con suite de tests: el hook corre check y, si el commit los
// toca, también test (AGENTS.md §Verificación).
const TESTED_WORKSPACES = new Set(["@carta/core"]);

function runNpmScript(script, workspace) {
  const result = spawnSync("npm", ["run", script, "-w", workspace], {
    shell: true,
    encoding: "utf8",
  });
  if (result.status !== 0) {
    const output = `${result.stdout ?? ""}${result.stderr ?? ""}`.trim();
    console.error(`\nFalló el ${script} de ${workspace}.\n`);
    if (output) console.error(output);
    console.error(
      `\nCorregí los errores y volvé a commitear. Sin --no-verify para agentes; escape humano: la terminal.\n`,
    );
    process.exit(1);
  }
}

const workspaces = affectedWorkspaces(stagedFiles());
if (workspaces.length === 0) process.exit(0);

for (const workspace of workspaces) runNpmScript("check", workspace);

const testedWorkspaces = workspaces.filter((workspace) =>
  TESTED_WORKSPACES.has(workspace),
);
for (const workspace of testedWorkspaces) runNpmScript("test", workspace);

console.log(
  testedWorkspaces.length > 0
    ? `check OK: ${workspaces.join(", ")} · test OK: ${testedWorkspaces.join(", ")}`
    : `check OK: ${workspaces.join(", ")}`,
);
