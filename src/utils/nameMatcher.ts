/** Letters and digits only, so "spiderman" finds "Spider-Man" and "spdr" finds "SP//dr". */
const simplify = (text: string): string =>
  text.normalize('NFD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Tests whether a name contains the typed text. Text with no letters or digits matches everything. */
export const nameMatcher = (text: string): ((name: string) => boolean) => {
  const wanted = simplify(text);
  return name => simplify(name).includes(wanted);
};
