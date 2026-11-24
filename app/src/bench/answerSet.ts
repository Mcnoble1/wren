/**
 * Hand-labelled answers to the built-in books' questions, written to look like
 * what young children say (and what a speech recogniser hears). `ok` is the
 * label a teacher would give. Used to compare the rules, Gemini Nano and
 * Gemini in the cloud. These are made-up answers, not real children's data.
 */
export interface AnswerItem {
  story: string;
  page: number;
  answer: string;
  ok: boolean;
  /** what makes this case interesting */
  kind: 'exact' | 'phrase' | 'paraphrase' | 'misheard' | 'wrong-page-word' | 'wrong' | 'wrong-colour-number' | 'filler' | 'echo';
}

const A = (story: string, page: number, kind: AnswerItem['kind'], ok: boolean, ...answers: string[]): AnswerItem[] => answers.map((answer) => ({ story, page, answer, ok, kind }));

export const ANSWER_SET: AnswerItem[] = [
  // The Big Red Ball
  ...A('big-red-ball', 0, 'exact', true, 'red'),
  ...A('big-red-ball', 0, 'phrase', true, "it's red"),
  ...A('big-red-ball', 0, 'wrong-colour-number', false, 'blue'),
  ...A('big-red-ball', 0, 'wrong-page-word', false, 'big'),
  ...A('big-red-ball', 1, 'exact', true, 'she kicks it'),
  ...A('big-red-ball', 1, 'paraphrase', true, 'she hits it with her foot'),
  ...A('big-red-ball', 1, 'wrong', false, 'she throws it'),
  ...A('big-red-ball', 1, 'wrong-page-word', false, 'up'),
  ...A('big-red-ball', 2, 'exact', true, 'in the mango tree'),
  ...A('big-red-ball', 2, 'phrase', true, 'up in the tree'),
  ...A('big-red-ball', 2, 'wrong', false, 'on the roof'),
  ...A('big-red-ball', 2, 'filler', false, 'um I dont know'),
  ...A('big-red-ball', 3, 'exact', true, 'a mango'),
  ...A('big-red-ball', 3, 'misheard', true, 'mangoes'),
  ...A('big-red-ball', 3, 'wrong-page-word', false, 'the ball'),
  ...A('big-red-ball', 3, 'wrong', false, 'an orange'),
  // Hen and the Rain
  ...A('hen-and-rain', 0, 'exact', true, 'a big cloud'),
  ...A('hen-and-rain', 0, 'wrong-page-word', false, 'the sky'),
  ...A('hen-and-rain', 0, 'wrong', false, 'a dog'),
  ...A('hen-and-rain', 1, 'exact', true, 'the rain'),
  ...A('hen-and-rain', 1, 'paraphrase', true, 'water falling from the sky'),
  ...A('hen-and-rain', 1, 'wrong-page-word', false, 'the hen'),
  ...A('hen-and-rain', 2, 'exact', true, 'in the bag'),
  ...A('hen-and-rain', 2, 'paraphrase', true, "inside Tobi's sack"),
  ...A('hen-and-rain', 2, 'wrong', false, 'under the table'),
  ...A('hen-and-rain', 3, 'exact', true, 'dry'),
  ...A('hen-and-rain', 3, 'paraphrase', true, 'not wet anymore'),
  ...A('hen-and-rain', 3, 'wrong', false, 'wet'),
  // Tolu and the Danfo
  ...A('tolu-danfo', 0, 'exact', true, 'at the bus stop'),
  ...A('tolu-danfo', 0, 'paraphrase', true, 'where buses stop for people'),
  ...A('tolu-danfo', 0, 'wrong-page-word', false, 'morning'),
  ...A('tolu-danfo', 0, 'wrong-page-word', false, 'on the busy road'),
  ...A('tolu-danfo', 0, 'echo', false, 'Tolu and Mama wait'),
  ...A('tolu-danfo', 1, 'exact', true, 'yellow'),
  ...A('tolu-danfo', 1, 'misheard', true, 'yelow'),
  ...A('tolu-danfo', 1, 'wrong-colour-number', false, 'blue'),
  ...A('tolu-danfo', 1, 'wrong-page-word', false, 'Oshodi'),
  ...A('tolu-danfo', 2, 'exact', true, 'five'),
  ...A('tolu-danfo', 2, 'misheard', true, '5'),
  ...A('tolu-danfo', 2, 'wrong-colour-number', false, 'three'),
  ...A('tolu-danfo', 2, 'wrong-colour-number', false, 'many coins'),
  ...A('tolu-danfo', 3, 'exact', true, 'one coin'),
  ...A('tolu-danfo', 3, 'paraphrase', true, 'some money'),
  ...A('tolu-danfo', 3, 'wrong', false, 'a sweet'),
  ...A('tolu-danfo', 3, 'wrong-page-word', false, 'a big smile'),
  ...A('tolu-danfo', 4, 'exact', true, 'she hugs her'),
  ...A('tolu-danfo', 4, 'paraphrase', true, 'she holds her tight'),
  ...A('tolu-danfo', 4, 'wrong', false, 'she shouts at her'),
  // Musa's Harmattan Kite
  ...A('musa-kite', 0, 'exact', true, 'dry'),
  ...A('musa-kite', 0, 'wrong', false, 'wet'),
  ...A('musa-kite', 0, 'wrong-page-word', false, 'strong'),
  ...A('musa-kite', 1, 'exact', true, 'a kite'),
  ...A('musa-kite', 1, 'paraphrase', true, 'a toy that flies in the wind'),
  ...A('musa-kite', 1, 'wrong-page-word', false, 'paper'),
  ...A('musa-kite', 1, 'wrong', false, 'a car'),
  ...A('musa-kite', 2, 'exact', true, 'a bird'),
  ...A('musa-kite', 2, 'wrong-page-word', false, 'the sky'),
  ...A('musa-kite', 2, 'wrong', false, 'a plane'),
  ...A('musa-kite', 3, 'exact', true, 'Zainab'),
  ...A('musa-kite', 3, 'misheard', true, 'zaynab'),
  ...A('musa-kite', 3, 'paraphrase', true, 'his little sister'),
  ...A('musa-kite', 3, 'wrong-page-word', false, 'Musa'),
  ...A('musa-kite', 4, 'exact', true, 'one'),
  ...A('musa-kite', 4, 'wrong-colour-number', false, 'two'),
  ...A('musa-kite', 4, 'filler', false, 'hmm'),
  // Light Is Back!
  ...A('up-nepa', 0, 'exact', true, 'the generator'),
  ...A('up-nepa', 0, 'paraphrase', true, 'a machine that makes light'),
  ...A('up-nepa', 0, 'wrong-page-word', false, 'a bee'),
  ...A('up-nepa', 1, 'exact', true, 'his grandmother'),
  ...A('up-nepa', 1, 'paraphrase', true, 'his grandma'),
  ...A('up-nepa', 1, 'exact', true, 'Nne'),
  ...A('up-nepa', 1, 'wrong', false, 'his teacher'),
  ...A('up-nepa', 2, 'exact', true, 'in a pot'),
  ...A('up-nepa', 2, 'wrong-page-word', false, 'the tortoise'),
  ...A('up-nepa', 2, 'wrong', false, 'in a box'),
  ...A('up-nepa', 3, 'exact', true, 'the bulbs'),
  ...A('up-nepa', 3, 'paraphrase', true, 'the lights'),
  ...A('up-nepa', 3, 'wrong-page-word', false, 'the street'),
  ...A('up-nepa', 4, 'exact', true, 'finish the story'),
  ...A('up-nepa', 4, 'paraphrase', true, 'tell the end of the tale'),
  ...A('up-nepa', 4, 'wrong', false, 'go to bed'),
  ...A('up-nepa', 4, 'echo', false, 'Chidi wanted Nne'),
  // Kemi and the Silver Fish
  ...A('fishing-boat', 0, 'exact', true, 'Uncle Bayo'),
  ...A('fishing-boat', 0, 'paraphrase', true, 'her uncle'),
  ...A('fishing-boat', 0, 'wrong-page-word', false, 'the canoe'),
  ...A('fishing-boat', 1, 'exact', true, 'a mirror'),
  ...A('fishing-boat', 1, 'paraphrase', true, 'glass you see your face in'),
  ...A('fishing-boat', 1, 'wrong-page-word', false, 'the sun'),
  ...A('fishing-boat', 2, 'exact', true, 'silver'),
  ...A('fishing-boat', 2, 'wrong-colour-number', false, 'gold'),
  ...A('fishing-boat', 2, 'wrong-page-word', false, 'enormous'),
  ...A('fishing-boat', 3, 'exact', true, 'at the market'),
  ...A('fishing-boat', 3, 'paraphrase', true, 'where people buy and sell things'),
  ...A('fishing-boat', 3, 'wrong', false, 'at school'),
  ...A('fishing-boat', 4, 'exact', true, 'let it go'),
  ...A('fishing-boat', 4, 'paraphrase', true, 'put it back in the water'),
  ...A('fishing-boat', 4, 'wrong', false, 'eat it'),
  ...A('fishing-boat', 4, 'wrong-page-word', false, 'small fish'),
  ...A('fishing-boat', 5, 'exact', true, 'on Saturday'),
  ...A('fishing-boat', 5, 'misheard', true, 'saturdays'),
  ...A('fishing-boat', 5, 'wrong', false, 'on Monday'),
  ...A('fishing-boat', 5, 'paraphrase', true, 'every weekend'),
];
