/** Environment for commands run on the user's behalf: no private-backend plumbing leaks into their shell. */
export function sanitizedChildEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = { ...env };
  const privateBackend = Boolean(env.OPENCODE_TOKEN);
  for (const key of Object.keys(out)) {
    if (key.startsWith('OPENCODE_')) delete out[key];
  }
  delete out.ELECTRON_RUN_AS_NODE;
  if (privateBackend) {
    delete out.PORT;
    delete out.HOST;
    delete out.NODE_ENV;
  }
  return out;
}
