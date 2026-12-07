/** Numeric version found in a model id, e.g. "gemini-3.8-flash" → 3.8, "gpt-6.1" → 6.1. */
export const versionOf = (id: string) => Number(/(\d+(?:[.-]\d+)?)/.exec(id)?.[1]?.replace('-', '.') ?? 0);
