/** What is read aloud. The message on screen is not changed. */
export const toSpokenText = (text: string): string =>
  text
    .replace(/```[\s\S]*?(```|$)/g, ' The code is on the screen. ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(
      /https?:\/\/(?:www\.)?([^\s/]+)\S*?(?=[.,!?]?(\s|$))/g,
      'a link to $1',
    )
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/\*(smiles)\*/gi, '')
    .replace(/(\*\*|__|`)/g, '')
    .replace(/\p{Extended_Pictographic}\uFE0F?/gu, '')
    .replace(/\be\.g\./gi, 'for example')
    .replace(/\bi\.e\./gi, 'that is')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
