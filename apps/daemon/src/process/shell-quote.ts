/** One argument for `sh -c`, quoted so the shell passes it through untouched. */
export const shellQuote = (value: string) => `'${value.replaceAll("'", `'\\''`)}'`;
