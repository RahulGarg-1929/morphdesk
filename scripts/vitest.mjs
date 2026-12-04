/**
 * Runs Vitest with a normalised working directory.
 *
 * On Windows an editor can open the project as "c:\..." while Node resolves
 * modules as "C:\...". Vitest then loads two copies of its runner and every
 * describe() fails with "Cannot read properties of undefined (reading 'config')".
 * Upper-casing the drive letter before Vitest starts avoids the split.
 */
import { spawnSync } from "node:child_process";

const cwd = process.cwd().replace(/^[a-z]:/, (drive) => drive.toUpperCase());
const args = process.argv.slice(2);
const result = spawnSync("npx", ["vitest", ...(args.length ? args : ["run"])], { cwd, stdio: "inherit", shell: true });
process.exit(result.status ?? 1);
