import type { Speaker } from '../../mission-kit'

// Every line of the barn wall. The recordings carry the same names (lanes/coat/words.md).
export const words: Readonly<Record<string, Speaker>> = {
  'wb-barn': { who: 'arelia', is: 'Skolið hlöðuna líka, elskurnar mínar.', en: 'Rinse the barn too, my dears.' },
  'wb-what': { who: 'arelia', is: 'Bíddu nú við. Hvað er þetta?', en: 'Wait a moment. What is that?' },
  'wb-boy': { who: 'arelia', is: 'Jói minn málaði þetta! Þá var hann sjö ára.', en: 'My Jói painted that! He was seven years old.' },
}
