const { spawn } = require("child_process");
const { join } = require("path");

const ROOT = process.cwd();
const child = spawn("node", [join("tests", "acceptance_regression.cjs")], {
  cwd: ROOT,
  stdio: "inherit",
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});
