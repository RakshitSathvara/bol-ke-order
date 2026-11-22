/**
 * Runs after `npm install` (the "prepare" script) and switches on the git
 * hooks in this folder. Skipped on Vercel and in CI, where nobody commits,
 * and never allowed to fail an install.
 */
if (process.env.CI || process.env.VERCEL) process.exit(0);

try {
  const { default: husky } = await import("husky");
  const message = husky();
  if (message) console.log(`husky: ${message}`);
} catch {
  // Dev tools are not installed (`npm install --omit=dev`): no hooks to set up.
}
