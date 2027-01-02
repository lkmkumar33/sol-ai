// Built-ins are seeded once and then live in the database, so a new default
// prompt must be applied to existing installs. Only an untouched earlier default
// (matched by hash) is replaced; prompts edited by the user are kept.
export const PREVIOUS_PROMPT_HASHES: Record<string, number> = {
  SOL: 1153578079,
  Vidya: 2998160226,
};

export const hashPrompt = (text: string): number => {
  let h = 5381;
  for (let i = 0; i < text.length; i++) {
    // eslint-disable-next-line no-bitwise
    h = (h * 33 + text.charCodeAt(i)) >>> 0;
  }
  return h;
};
