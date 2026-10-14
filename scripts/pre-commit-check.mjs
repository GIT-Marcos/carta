import { execSync, spawnSync } from "node:child_process";

const WORKSPACE_MAP = [
  [/^apps\/admin\//, "@pedidos/admin"],
  [/^apps\/demo-site\//, "@pedidos/demo-site"],
  [/^packages\/core\//, "@pedidos/core"],
  [/^packages\/ui\//, "@pedidos/ui"],
  [/^ops\//, "@pedidos/ops"],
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

const workspaces = affectedWorkspaces(stagedFiles());
if (workspaces.length === 0) process.exit(0);

for (const workspace of workspaces) {
  const result = spawnSync("npm", ["run", "check", "-w", workspace], {
    shell: true,
    encoding: "utf8",
  });
  if (result.status !== 0) {
    const output = `${result.stdout ?? ""}${result.stderr ?? ""}`.trim();
    console.error(`\nFalló el check de ${workspace}.\n`);
    if (output) console.error(output);
    console.error(
      `\nCorregí los errores y volvé a commitear. Sin --no-verify para agentes; escape humano: la terminal.\n`,
    );
    process.exit(1);
  }
}

console.log(`check OK: ${workspaces.join(", ")}`);
