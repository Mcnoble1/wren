/**
 * Built-in library: original stories written for Wren, levelled 1–4.
 * They ship with questions and word meanings so the app is fully useful
 * with no AI at all, and give Gemini Nano good material to work with.
 */
import type { Story } from '../core/story';

const base = { origin: 'built_in' as const, createdAt: 0 };

export const BUILT_IN: Story[] = [
  {
    ...base,
    id: 'big-red-ball',
    names: ['Ada'],
    title: 'The Big Red Ball',
    level: 1,
    glossary: { ball: 'a round toy you can kick or throw' },
    pages: [
      {
        text: 'Ada has a ball. It is a big red ball.',
        scene: { place: 'compound', time: 'day', props: ['ball', 'sun', 'tree'], kids: 1 },
        question: { q: 'What colour is the ball?', keywords: ['red'], hint: 'Look at the last word before ball.' },
      },
      {
        text: 'Ada kicks the ball. Up, up, up it goes!',
        scene: { place: 'compound', time: 'day', props: ['ball', 'cloud', 'house'], kids: 1 },
        question: { q: 'What does Ada do to the ball?', keywords: ['kicks', 'kick'], hint: 'She uses her foot.' },
      },
      {
        text: 'The ball is in the mango tree. Oh no!',
        scene: { place: 'compound', time: 'day', props: ['tree', 'mango', 'ball'], kids: 1 },
        question: { q: 'Where is the ball now?', keywords: ['tree', 'mango'], hint: 'Look up high.' },
      },
      {
        text: 'A mango falls. The ball falls too. Ada has a ball and a mango!',
        scene: { place: 'compound', time: 'day', props: ['mango', 'ball', 'sun'], kids: 1 },
        question: { q: 'What falls with the ball?', keywords: ['mango'], hint: 'It is a sweet fruit.' },
      },
    ],
  },
  {
    ...base,
    id: 'hen-and-rain',
    names: ['Tobi'],
    title: 'Hen and the Rain',
    level: 1,
    glossary: { hen: 'a mother chicken' },
    pages: [
      {
        text: 'The sky is grey. The hen sees a big cloud.',
        scene: { place: 'farm', time: 'rain', props: ['hen', 'cloud'], kids: 0 },
        question: { q: 'What does the hen see?', keywords: ['cloud'], hint: 'It is up in the grey sky.' },
      },
      {
        text: 'Drip, drop, drip! The rain is here. Run, hen, run!',
        scene: { place: 'farm', time: 'rain', props: ['hen', 'rain', 'house'], kids: 0 },
        question: { q: 'What is here?', keywords: ['rain'], hint: 'Drip, drop!' },
      },
      {
        text: 'Tobi has a big bag. The hen runs in.',
        scene: { place: 'farm', time: 'rain', props: ['bag', 'hen', 'rain'], kids: 1 },
        question: { q: 'Where does the hen run?', keywords: ['bag', 'in'], hint: 'Tobi has something big.' },
      },
      {
        text: 'The sun is back. The hen is dry. Thank you, Tobi!',
        scene: { place: 'farm', time: 'day', props: ['sun', 'hen', 'flower'], kids: 1 },
        question: { q: 'Is the hen wet or dry?', keywords: ['dry'], hint: 'The bag kept her safe.' },
      },
    ],
  },
  {
    ...base,
    id: 'tolu-danfo',
    names: ['Tolu', 'Mama', 'Oshodi'],
    title: 'Tolu and the Danfo',
    level: 2,
    glossary: {
      danfo: 'a yellow bus that carries people in Lagos',
      conductor: 'the person on a bus who calls stops and takes the money',
      fare: 'money you pay to ride a bus',
    },
    pages: [
      {
        text: 'Tolu and Mama wait at the bus stop. The road is very busy this morning.',
        scene: { place: 'road', time: 'day', props: ['bus', 'sun'], kids: 1 },
        question: { q: 'Where do Tolu and Mama wait?', keywords: ['bus', 'stop'], hint: 'Look at the first sentence.' },
      },
      {
        text: 'A yellow danfo stops. The conductor shouts, "Oshodi! Oshodi! Enter with your change!"',
        scene: { place: 'road', time: 'day', props: ['bus'], kids: 1 },
        question: { q: 'What colour is the danfo?', keywords: ['yellow'], hint: 'It is the colour of the sun.' },
      },
      {
        text: 'Tolu holds the fare in her hand. She counts five coins. One, two, three, four, five!',
        scene: { place: 'road', time: 'day', props: ['bus', 'bag'], kids: 1 },
        question: { q: 'How many coins does Tolu count?', keywords: ['five', '5'], hint: 'Count with her!' },
      },
      {
        text: 'An old man has no change. Tolu gives him one coin. He smiles a big smile.',
        scene: { place: 'road', time: 'day', props: ['bus'], kids: 1 },
        question: { q: 'What does Tolu give the old man?', keywords: ['coin', 'one'], hint: 'She had five of them.' },
      },
      {
        text: 'Mama hugs Tolu. "A kind heart is the best fare," she says.',
        scene: { place: 'road', time: 'evening', props: ['bus', 'sun'], kids: 1 },
        question: { q: 'What does Mama do?', keywords: ['hugs', 'hug'], hint: 'She holds Tolu close.' },
      },
    ],
  },
  {
    ...base,
    id: 'musa-kite',
    names: ['Musa', 'Zainab', 'Kano'],
    title: "Musa's Harmattan Kite",
    level: 2,
    glossary: {
      harmattan: 'the dry, dusty wind that blows in December',
      kite: 'a light toy that flies on a long string',
      string: 'a long thin rope',
    },
    pages: [
      {
        text: 'It is harmattan in Kano. The air is dry and the wind is strong.',
        scene: { place: 'compound', time: 'harmattan', props: ['tree', 'house'], kids: 1 },
        question: { q: 'Is the air wet or dry?', keywords: ['dry'], hint: 'Harmattan air has no rain in it.' },
      },
      {
        text: 'Musa makes a kite with paper, two sticks and a long string.',
        scene: { place: 'compound', time: 'harmattan', props: ['kite'], kids: 1 },
        question: { q: 'What does Musa make?', keywords: ['kite'], hint: 'It flies in the wind.' },
      },
      {
        text: 'He runs and runs. The kite jumps into the sky like a bird.',
        scene: { place: 'compound', time: 'harmattan', props: ['kite', 'cloud'], kids: 1 },
        question: { q: 'What is the kite like?', keywords: ['bird'], hint: 'It has wings and flies.' },
      },
      {
        text: 'His little sister Zainab wants a turn. Musa gives her the string.',
        scene: { place: 'compound', time: 'harmattan', props: ['kite', 'tree'], kids: 2 },
        question: { q: 'Who wants a turn?', keywords: ['zainab', 'sister'], hint: 'She is his little sister.' },
      },
      {
        text: 'Now two happy faces look up at one kite, dancing in the dusty wind.',
        scene: { place: 'compound', time: 'harmattan', props: ['kite', 'sun'], kids: 2 },
        question: { q: 'How many kites are there?', keywords: ['one', '1'], hint: 'Two faces, but how many kites?' },
      },
    ],
  },
  {
    ...base,
    id: 'up-nepa',
    names: ['Chidi', 'Nne', 'NEPA'],
    title: 'Light Is Back!',
    level: 3,
    glossary: {
      generator: 'a machine that makes electricity when there is no light',
      lantern: 'a lamp you can carry',
      neighbours: 'people who live near you',
    },
    pages: [
      {
        text: 'The whole street was dark. Somewhere, a generator was humming like a tired bee.',
        scene: { place: 'compound', time: 'night', props: ['moon', 'stars', 'house'], kids: 0 },
        question: { q: 'What was humming like a bee?', keywords: ['generator'], hint: 'It is a machine.' },
      },
      {
        text: 'Chidi sat with his grandmother beside a small lantern. "Tell me a story, Nne," he said.',
        scene: { place: 'home', time: 'night', props: ['bulb', 'moon'], kids: 1 },
        question: { q: 'Who did Chidi sit with?', keywords: ['grandmother', 'nne'], hint: 'He calls her Nne.' },
      },
      {
        text: 'Nne told him about the tortoise who tried to keep all the wisdom of the world in one pot.',
        scene: { place: 'home', time: 'night', props: ['pot', 'moon'], kids: 1 },
        question: { q: 'Where did the tortoise keep the wisdom?', keywords: ['pot'], hint: 'Look near the end of the page.' },
      },
      {
        text: 'Just as the pot broke in the story, every bulb on the street came on at once.',
        scene: { place: 'compound', time: 'night', props: ['bulb', 'house', 'stars'], kids: 1 },
        question: { q: 'What came on at once?', keywords: ['bulb', 'bulbs', 'light'], hint: 'They hang on the street.' },
      },
      {
        text: '"Up NEPA!" shouted all the neighbours. Chidi laughed. "Nne, finish the story first!"',
        scene: { place: 'compound', time: 'night', props: ['bulb', 'house', 'moon'], kids: 2 },
        question: { q: 'What did Chidi want Nne to do?', keywords: ['finish', 'story'], hint: 'He wanted to hear the end.' },
      },
    ],
  },
  {
    ...base,
    id: 'fishing-boat',
    names: ['Kemi', 'Bayo', 'Uncle'],
    title: 'Kemi and the Silver Fish',
    level: 4,
    glossary: {
      lagoon: 'a calm stretch of water near the sea',
      shimmer: 'to shine with a soft, shaking light',
      canoe: 'a long, thin boat you move with a paddle',
      promise: 'words that say you will surely do something',
    },
    pages: [
      {
        text: 'Every Saturday, Kemi went out on the lagoon with Uncle Bayo in his narrow wooden canoe.',
        scene: { place: 'beach', time: 'day', props: ['boat', 'sun', 'palm'], kids: 1 },
        question: { q: 'Who did Kemi go out with?', keywords: ['uncle', 'bayo'], hint: 'He owns the canoe.' },
      },
      {
        text: 'The water was so still that it looked like a mirror, and the morning sun made it shimmer.',
        scene: { place: 'beach', time: 'day', props: ['boat', 'sun'], kids: 1 },
        question: { q: 'What did the water look like?', keywords: ['mirror'], hint: 'You see your face in one.' },
      },
      {
        text: 'Suddenly the net grew heavy. "Pull, Kemi, pull!" laughed Uncle Bayo. Out came one enormous silver fish.',
        scene: { place: 'beach', time: 'day', props: ['boat', 'fish'], kids: 1 },
        question: { q: 'What colour was the fish?', keywords: ['silver'], hint: 'It shines like a coin.' },
      },
      {
        text: 'The fish looked at Kemi with one round eye. It was so beautiful that she did not want it to be sold at the market.',
        scene: { place: 'beach', time: 'day', props: ['fish', 'boat'], kids: 1 },
        question: { q: 'Where would the fish be sold?', keywords: ['market'], hint: 'Look at the end of the page.' },
      },
      {
        text: '"We caught plenty of small fish today," said Uncle Bayo gently. "Shall we let this one go?"',
        scene: { place: 'beach', time: 'evening', props: ['boat', 'fish', 'sun'], kids: 1 },
        question: { q: 'What did Uncle Bayo want to do?', keywords: ['go', 'let', 'free'], hint: 'He asked a question.' },
      },
      {
        text: 'Kemi lowered the fish into the water. With a flick of its tail it was gone, and she made a promise to come back every Saturday.',
        scene: { place: 'beach', time: 'evening', props: ['boat', 'sun', 'palm'], kids: 1 },
        question: { q: 'When will Kemi come back?', keywords: ['saturday'], hint: 'It is a day of the week.' },
      },
    ],
  },
];
