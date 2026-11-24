/**
 * Sight words: the small, very common words children learn to know on sight.
 * Explaining "it" or "the" with a language model gives odd answers and wastes
 * time, so Wren just says them and encourages the child to say them back.
 */
const SIGHT = new Set(
  `a an the and but or so to too of in on at by up down out off into for from with is am are was were be been
   it its it's i i'm me my you your he him his she her we us our they them their this that these those there here
   has have had do does did can could will would shall should may not no yes all some any very just then than
   what who where when why how which as if go goes went come came see saw look said says get got put let`
    .split(/\s+/)
    .filter(Boolean),
);

export function isSightWord(norm: string): boolean {
  return SIGHT.has(norm.toLowerCase());
}

export function sightHelp(word: string): { meaning: string; example: string } {
  return { meaning: `"${word}" is a word we see a lot. Listen, then say it with me!`, example: '' };
}
