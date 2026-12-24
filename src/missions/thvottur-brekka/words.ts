import type { Speaker } from '../../mission-kit'

// Every line of the big wash. The recordings carry the same names (lanes/coat/words.md).
export const words: Readonly<Record<string, Speaker>> = {
  'wb-1': { who: 'arelia', is: 'Öll fjölskyldan er að koma í kvöld!', en: 'The whole family is coming tonight!' },
  'wb-2': { who: 'arelia', is: 'Og sjáið húsið! Grátt eftir veturinn.', en: 'And look at the house! Grey from the winter.' },
  'wb-pane': { who: 'arelia', is: 'Ég sé ekkert út!', en: 'I cannot see out at all!' },
  'wb-hello': { who: 'arelia', is: 'Nei, þarna eruð þið. Hæ!', en: 'Oh, there you are. Hello!' },
  'wb-roof': { who: 'arelia', is: 'Og þakið! Þar er komið heilt tún.', en: 'And the roof! There’s a whole meadow up there.' },
  'wb-white': { who: 'arelia', is: 'Hvítt og grænt. Eins og nýtt!', en: 'White and green. As good as new!' },
}
