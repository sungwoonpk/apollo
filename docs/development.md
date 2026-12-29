# Development

## Scripts

| Command | What it does |
|---------|--------------|
| `pnpm dev` | run the app in development; it restarts the main process when main code changes |
| `pnpm -r typecheck` | TypeScript strict check across packages |
| `pnpm lint` | ESLint (no `any`, no `console`, hook rules) |
| `pnpm -r test` | all unit/integration suites (Vitest) |
| `pnpm eval` | agent eval harness against the real LLM (skips without a key); `EVAL_ENGINE=ollama`, `rules` or `offline` scores the free offline assistant instead |
| `pnpm strings:inventory` | regenerate `strings-inventory.md` after changing `strings.ts` |
| `pnpm --filter @apollo/desktop fetch-models` | download the on-device embedding model (build time only) |
| `pnpm --filter @apollo/desktop package` | build installable artifacts into `apps/desktop/release/` |

Tests run under the Node ABI and dev/packaging under the Electron ABI; the
`native-abi.mjs` script swaps `better-sqlite3`'s binary automatically via the
`pretest`/`predev`/`prepackage` hooks. While `pnpm dev` is running the binary is the
Electron one, so run `node apps/desktop/scripts/native-abi.mjs node` (or stop dev) before
tests, or most main-process suites fail to load.

## Screenshots

`APOLLO_DEMO=1 APOLLO_SHOTS=<dir> pnpm --filter @apollo/desktop dev` seeds sample data, captures the orb states, every Workspace view in light and dark (including To Do with a to-do's details and the due date month, Edit Home, and the minimum window size), Settings, the sign-in dialog and the account menu, onboarding (the first run, signing in again, and the reset code boxes) and Quick Capture through `webContents.capturePage`, then quits. It needs no screen-recording permission and exists only in development builds. Prefix the command with `env -u ELECTRON_RUN_AS_NODE` if your shell sets that variable.

## Signing in while developing

In the sign-in form, `admin` for both the email and the password signs in to a local account (`admin@apollo.dev`), which is made the first time. It works only when the app runs from source (`pnpm dev`, also with `APOLLO_DEMO=1`); an installed app refuses it in the form and in the main process. The demo account `demo@apollo.app` (password `Apollo demo!`) has a finished setup, to see what a second computer looks like.
