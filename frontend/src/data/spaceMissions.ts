/** Real missions, each checked against the space agency page in `source` on 1 January 2027. */
import type { WorldId } from './worlds';
export type Agency = 'NASA' | 'ISRO' | 'ESA' | 'JAXA';
export interface Mission { name: string; world: WorldId; agencies: Agency[]; year: string; asked: string; found: string; source: string }

const N = 'https://science.nasa.gov/mission/';
export const MISSIONS: Mission[] = [
  { name: 'Parker Solar Probe', world: 'sun', agencies: ['NASA'], year: 'Launched 2018', asked: 'Why is the Sun’s outer air hotter than its surface?', found: 'It has flown closer to the Sun than any other spacecraft, about 6 million km away, and passed through that outer air.', source: N + 'parker-solar-probe/' },
  { name: 'Aditya-L1', world: 'sun', agencies: ['ISRO'], year: 'Launched 2023', asked: 'What happens on the Sun when a flare goes off?', found: 'India’s first solar observatory watched a powerful flare in ultraviolet light in February 2024. It saw the lower layers brighten as the outer air heated up.', source: 'https://www.isro.gov.in/SUIT_Aditya-L1_Captures_SolarFlare.html' },
  { name: 'MESSENGER', world: 'mercury', agencies: ['NASA'], year: '2004 to 2015', asked: 'What is the closest planet to the Sun made of?', found: 'The first spacecraft to orbit Mercury mapped the whole planet and found strong signs of ice in its shadowed polar craters.', source: N + 'messenger/' },
  { name: 'BepiColombo', world: 'mercury', agencies: ['ESA', 'JAXA'], year: 'Arrived 2026', asked: 'How did a planet form so close to the Sun?', found: 'It went into orbit on 21 November 2026, then split into two orbiters. Their science work is due to start in April 2027.', source: 'https://www.esa.int/articles/about-us/directorates/operations/bepicolombo-safely-in-mercury-orbit-despite-unexpected-challenge' },
  { name: 'Magellan', world: 'venus', agencies: ['NASA'], year: '1989 to 1994', asked: 'What is hidden under the clouds of Venus?', found: 'Its radar mapped the ground. Thirty years later, scientists looked again and saw that a volcano’s opening had changed shape in eight months.', source: 'https://www.jpl.nasa.gov/news/nasas-magellan-data-reveals-volcanic-activity-on-venus' },
  { name: 'NISAR', world: 'earth', agencies: ['NASA', 'ISRO'], year: 'Launched 2025', asked: 'How is the ground under us moving?', found: 'Built by the two agencies together, its two radars see through cloud and darkness. They can notice land or ice shifting by about a centimetre.', source: N + 'nisar/mission-overview/' },
  { name: 'Apollo 11', world: 'moon', agencies: ['NASA'], year: '1969', asked: 'Can people land on another world and come home?', found: 'Neil Armstrong and Buzz Aldrin walked on the Moon while Michael Collins stayed in orbit. The rocks they brought back are still being studied.', source: 'https://www.nasa.gov/mission/apollo-11/' },
  { name: 'Chandrayaan-1', world: 'moon', agencies: ['ISRO', 'NASA'], year: '2008 to 2009', asked: 'Is the Moon completely dry?', found: 'No. A NASA instrument on this Indian spacecraft found traces of water in the Moon’s soil. Later work with the same data found ice in dark polar craters.', source: N + 'chandrayaan-1/' },
  { name: 'Chandrayaan-3', world: 'moon', agencies: ['ISRO'], year: '2023', asked: 'What is the ground like near the Moon’s south pole?', found: 'India made the first soft landing in that region. Its rover fired a laser at the soil and found sulphur, which instruments in orbit could not detect.', source: 'https://www.isro.gov.in/LIBSResults.html' },
  { name: 'Artemis II', world: 'moon', agencies: ['NASA'], year: '2026', asked: 'Is a new spaceship ready to take people to the Moon?', found: 'Four astronauts flew around the Moon and back in April 2026. They went farther from Earth than anyone before them.', source: 'https://www.nasa.gov/news-release/nasa-welcomes-record-setting-artemis-ii-moonfarers-back-to-earth/' },
  { name: 'Mars Orbiter Mission', world: 'mars', agencies: ['ISRO'], year: '2013 to 2022', asked: 'Can India reach Mars, and what will it see?', found: 'It reached Mars orbit on its first attempt. Its long, stretched orbit let it photograph the whole planet in one picture.', source: 'https://www.isro.gov.in/MarsOrbiterMissionSpacecraft.html' },
  { name: 'Perseverance', world: 'mars', agencies: ['NASA'], year: 'Landed 2021', asked: 'Did tiny living things ever exist on Mars?', found: 'In 2024 it drilled a spotted rock that might hold signs of ancient microbes. The spots can also form without life, so nobody knows yet.', source: 'https://www.nasa.gov/news-release/nasa-says-mars-rover-discovered-potential-biosignature-last-year/' },
  { name: 'Juno', world: 'jupiter', agencies: ['NASA'], year: 'Arrived 2016', asked: 'What is deep inside Jupiter?', found: 'Instead of a solid ball, the core seems to be large and partly dissolved. Scientists call it fuzzy.', source: N + 'juno/' },
  { name: 'Europa Clipper', world: 'jupiter', agencies: ['NASA'], year: 'Launched 2024', asked: 'Could the ocean under Europa’s ice support life?', found: 'It is still on its way, and is due to reach Jupiter in 2030.', source: N + 'europa-clipper/' },
  { name: 'Cassini-Huygens', world: 'saturn', agencies: ['NASA', 'ESA'], year: '1997 to 2017', asked: 'What are Saturn’s rings and moons like up close?', found: 'It flew through jets of icy spray from the small moon Enceladus, which has an ocean under its ice.', source: N + 'cassini/' },
  { name: 'Voyager 2', world: 'uranus', agencies: ['NASA'], year: 'Passed 1986', asked: 'What is the tilted planet like?', found: 'It is still the only spacecraft to have visited Uranus. Most of what we know up close comes from that one visit.', source: N + 'voyager/' },
  { name: 'Voyager 2', world: 'neptune', agencies: ['NASA'], year: 'Passed 1989', asked: 'What is at the edge of the planets?', found: 'It flew about 5,000 km above Neptune’s clouds, then studied its moon Triton. No spacecraft has been back.', source: N + 'voyager/' },
];

/** Questions scientists are still working on, and something to think about. */
export const UNKNOWN: Record<WorldId, { q: string; think: string }> = {
  sun: { q: 'Why is the Sun’s outer air hundreds of times hotter than its surface?', think: 'If you walk away from a fire, you get cooler. What could carry heat outwards and only let it go higher up?' },
  mercury: { q: 'Why does such a small planet have such a huge iron core?', think: 'Perhaps something knocked off its outer rock, or perhaps it formed that way. What evidence would help you choose?' },
  venus: { q: 'Did Venus once have oceans?', think: 'Venus and Earth are almost twins in size. What could have sent them down such different paths?' },
  earth: { q: 'How did life on Earth begin?', think: 'The oldest rocks have been melted, squashed and worn away. Where else could you look for clues?' },
  moon: { q: 'How much ice is hidden at the Moon’s poles?', think: 'Some craters there never see sunlight. How would you explore a place that is always dark and very cold?' },
  mars: { q: 'Was there ever life on Mars?', think: 'Suppose you found a strange pattern in a rock. How could you tell whether something living made it?' },
  jupiter: { q: 'How long will the Great Red Spot last?', think: 'People have been measuring it get smaller for more than a century. How would you predict what comes next?' },
  saturn: { q: 'How old are Saturn’s rings?', think: 'The ice looks very clean. Does that mean the rings are young, or could something be keeping them clean?' },
  uranus: { q: 'What tipped Uranus onto its side?', think: 'A giant collision is one idea. What other clues would a collision leave behind?' },
  neptune: { q: 'Why are Neptune’s winds the fastest of any planet?', think: 'Neptune gets very little heat from the Sun. Where else could the energy for the wind come from?' },
};

export const FACT_PAGE: Record<WorldId, string> = {
  sun: 'sun/facts/', mercury: 'mercury/facts/', venus: 'venus/venus-facts/', earth: 'earth/facts/', moon: 'moon/facts/', mars: 'mars/facts/', jupiter: 'jupiter/jupiter-facts/', saturn: 'saturn/facts/', uranus: 'uranus/facts/', neptune: 'neptune/neptune-facts/',
};
export const factUrl = (id: WorldId) => 'https://science.nasa.gov/' + FACT_PAGE[id];
export const agencyNames = (a: Agency[]) => a.join(' and ');
