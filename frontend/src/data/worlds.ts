/**
 * Everything the site says about each world, written for children.
 * Figures follow NASA's planetary fact sheets, rounded so they are easy to say aloud.
 */
export type WorldId = 'sun' | 'mercury' | 'venus' | 'earth' | 'moon' | 'mars' | 'jupiter' | 'saturn' | 'uranus' | 'neptune';
export type Level = 'starter' | 'explorer' | 'expert';

export interface Question { q: string; options: string[]; answer: number; why: string }
export interface Spot { lon: number; lat: number; title: string; text: string }

export interface World {
  id: WorldId;
  name: string;
  tagline: string;
  /** Colour of the sky you would see there; used as the page backdrop. */
  sky: string;
  texture: string;
  /** Horizontal radius in the flight scene. */
  size: number;
  tilt: number;
  about: Record<Level, string>;
  surface: { title: string; text: string; zoom: [number, number] };
  diameterKm: number;
  gravity: number;
  /** Length of one year in Earth days, or null when it does not apply. */
  yearDays: number | null;
  day: string;
  moons: string;
  temp: { low: number; high: number; text: string };
  spots: Spot[];
  facts: string[];
  pack: string;
  quiz: Question[];
  photo: { text: string; credit: string };
}

export const WORLDS: World[] = [
  {
    id: 'sun', name: 'The Sun', tagline: 'Our very own star', sky: '#E8741A', texture: 'sun', size: 2.5, tilt: 7,
    about: {
      starter: 'The Sun is a star. It looks big because it is the closest star to us. It gives us light and keeps us warm.',
      explorer: 'The Sun is a giant ball of glowing gas, mostly hydrogen and helium. It has no ground to stand on. Every planet travels around it.',
      expert: 'Deep in the Sun’s core, at about 15 million °C, hydrogen nuclei fuse into helium. That fusion releases the energy that becomes sunlight. The Sun holds about 99.8% of all the mass in the solar system.',
    },
    surface: { title: 'Rising and sinking gas', text: 'Hot gas rises, cools and sinks again, like soup boiling in a pot. Each bubble can be as wide as a big country.', zoom: [30, 55] },
    diameterKm: 1392700, gravity: 28, yearDays: null, day: 'About 27 Earth days for one spin', moons: 'None, but eight planets circle it',
    temp: { low: 5500, high: 5500, text: 'The part we see is about 5,500 °C. That is hot enough to turn iron into gas.' },
    spots: [
      { lon: -40, lat: 8, title: 'Hot, bright patches', text: 'Bright areas are extra active. Big bursts of light called solar flares can leap from places like these.' },
      { lon: 45, lat: -12, title: 'Sunspots', text: 'Sunspots look dark because they are a bit cooler than the gas around them. Many are bigger than Earth.' },
    ],
    facts: [
      'About one million Earths could fit inside the Sun.',
      'Sunlight takes about 8 minutes to reach you.',
      'The Sun is about 4.6 billion years old, and only around halfway through its life.',
    ],
    pack: 'Never look straight at the Sun, even with sunglasses on. It can hurt your eyes for good.',
    quiz: [
      { q: 'What is the Sun?', options: ['A planet', 'A star', 'A moon'], answer: 1, why: 'The Sun is the closest star to Earth.' },
      { q: 'How long does sunlight take to reach Earth?', options: ['About 8 minutes', 'About 8 days', 'No time at all'], answer: 0, why: 'Light is very fast, but the Sun is about 150 million km away.' },
      { q: 'Is it safe to look straight at the Sun?', options: ['Yes, with sunglasses', 'Yes, if you are quick', 'No, never'], answer: 2, why: 'Sunlight is strong enough to damage your eyes.' },
    ],
    photo: { text: 'Taken in ultraviolet light, which our eyes cannot see. The gold colour was added afterwards.', credit: 'NASA/GSFC/SDO' },
  },
  {
    id: 'mercury', name: 'Mercury', tagline: 'The smallest planet, and the fastest', sky: '#4A4B57', texture: 'mercury', size: 0.85, tilt: 0,
    about: {
      starter: 'Mercury is the smallest planet and the closest one to the Sun. It is grey and covered in craters, a lot like our Moon.',
      explorer: 'Mercury zooms around the Sun in only 88 Earth days. It has almost no air, so its days are roasting and its nights are freezing.',
      expert: 'Mercury’s iron core takes up about 85% of its radius. As the core cools, the whole planet shrinks, and that has pushed up long cliffs called lobate scarps.',
    },
    surface: { title: 'Grey dust and craters', text: 'Space rocks have been hitting Mercury for billions of years. With no wind or rain, the craters stay almost for ever.', zoom: [45, 45] },
    diameterKm: 4879, gravity: 0.38, yearDays: 88, day: 'Sunrise to sunrise takes 176 Earth days', moons: 'None',
    temp: { low: -180, high: 430, text: 'Boiling days and frozen nights: from 430 °C down to −180 °C.' },
    spots: [
      { lon: -32, lat: -11, title: 'A splash of bright rock', text: 'A space rock crashed here and threw bright dust in every direction, like a paint splat.' },
      { lon: 20, lat: 25, title: 'Craters inside craters', text: 'Older craters have newer ones on top of them.' },
    ],
    facts: [
      'On Mercury, one day is longer than one year.',
      'There is ice at Mercury’s poles, hidden in craters that never see the Sun.',
      'From Mercury, the Sun can look three times wider than it does from Earth.',
    ],
    pack: 'You would need protection from both extreme heat and extreme cold, and all your own air.',
    quiz: [
      { q: 'Which planet is closest to the Sun?', options: ['Mercury', 'Venus', 'Mars'], answer: 0, why: 'Mercury is the first planet from the Sun.' },
      { q: 'Why does Mercury have so many craters?', options: ['Volcanoes', 'Space rocks hit it', 'Rain'], answer: 1, why: 'There is no weather to wear the craters away.' },
      { q: 'How long is a year on Mercury?', options: ['88 Earth days', '365 Earth days', '10 Earth years'], answer: 0, why: 'It is close to the Sun, so its trip around is short and fast.' },
    ],
    photo: { text: 'The colours here are boosted to show different kinds of rock. Mercury really looks grey.', credit: 'NASA/Johns Hopkins APL/Carnegie Institution' },
  },
  {
    id: 'venus', name: 'Venus', tagline: 'The hottest planet of all', sky: '#C9822A', texture: 'venus_atmosphere', size: 1.18, tilt: 3,
    about: {
      starter: 'Venus is wrapped in thick yellow clouds. The clouds trap heat like a blanket, so Venus is the hottest planet.',
      explorer: 'Venus is almost the same size as Earth, but very different. Its air is mostly carbon dioxide, which traps heat and makes the ground hot enough to melt lead.',
      expert: 'The pressure on Venus’s surface is about 92 times Earth’s, like being 900 metres under the sea. A runaway greenhouse effect keeps the ground near 465 °C, day and night.',
    },
    surface: { title: 'Baked lava plains', text: 'Under the clouds the ground is flat, cracked rock made by volcanoes. The light there looks orange.', zoom: [60, 40] },
    diameterKm: 12104, gravity: 0.91, yearDays: 225, day: 'Sunrise to sunrise takes 117 Earth days', moons: 'None',
    temp: { low: 465, high: 465, text: 'About 465 °C everywhere, all day and all night. That is hotter than a pizza oven.' },
    spots: [
      { lon: -30, lat: 15, title: 'Clouds of acid', text: 'These clouds are made of sulphuric acid, not water. They race around the planet in about four days.' },
      { lon: 40, lat: -20, title: 'Hidden volcanoes', text: 'Venus has more volcanoes than any other planet. Choose “See under the clouds” to look at the ground.' },
    ],
    facts: [
      'Venus spins backwards. There, the Sun rises in the west.',
      'Venus is the brightest planet in our sky. Look for it just after sunset or before sunrise.',
      'The first spacecraft to send data from the ground of another planet landed on Venus in 1970.',
    ],
    pack: 'You could not visit in person. The best robots have lasted there only about two hours.',
    quiz: [
      { q: 'Why is Venus so hot?', options: ['It is closest to the Sun', 'Its thick air traps heat', 'It is on fire'], answer: 1, why: 'Mercury is closer to the Sun, but Venus has a thick blanket of air.' },
      { q: 'What is special about how Venus spins?', options: ['It does not spin', 'It spins backwards', 'It spins the fastest'], answer: 1, why: 'On Venus the Sun rises in the west and sets in the east.' },
      { q: 'What hides the ground on Venus?', options: ['Oceans', 'Thick clouds', 'Snow'], answer: 1, why: 'Spacecraft use radar to see through the clouds.' },
    ],
    photo: { text: 'Made with radar, which sees through the clouds. The orange matches photos taken on the ground.', credit: 'NASA/JPL' },
  },
  {
    id: 'earth', name: 'Earth', tagline: 'The only world we know with life', sky: '#2F78D0', texture: 'earth_daymap', size: 1.24, tilt: 23,
    about: {
      starter: 'Earth is our home. It is the only place we know with plants, animals and people. Most of it is covered in blue sea.',
      explorer: 'Earth is just the right distance from the Sun for liquid water. Its air gives us oxygen to breathe and helps block harmful rays.',
      expert: 'Earth’s crust is broken into tectonic plates that move a few centimetres each year, building mountains and causing earthquakes. Its magnetic field, made by the liquid iron outer core, helps protect us from the solar wind.',
    },
    surface: { title: 'Sea, soil, sand and ice', text: 'Water covers about 71% of Earth. The rest is forest, desert, grass, mountain and city.', zoom: [69, 33] },
    diameterKm: 12742, gravity: 1, yearDays: 365.25, day: '24 hours', moons: 'One',
    temp: { low: -89, high: 57, text: 'From −89 °C in Antarctica to 57 °C in Death Valley, the coldest and hottest air ever measured.' },
    spots: [
      { lon: 87, lat: 28, title: 'Mount Everest', text: 'The highest mountain above the sea: 8,849 metres. It is still growing, a tiny bit each year.' },
      { lon: -62, lat: -4, title: 'The Amazon', text: 'The largest rainforest on Earth. About one in ten of all known kinds of living things is found here.' },
      { lon: 12, lat: 23, title: 'The Sahara', text: 'The biggest hot desert, almost as large as China. Thousands of years ago it was green, with lakes.' },
    ],
    facts: [
      'Earth is not a perfect ball. It bulges a little around the middle because it spins.',
      'You are moving right now: Earth travels around the Sun at about 107,000 km an hour.',
      'Earth is the only planet that is not named after a Greek or Roman god.',
    ],
    pack: 'You are already here. No other world we know of could keep us alive without help.',
    quiz: [
      { q: 'What covers most of Earth?', options: ['Forest', 'Sand', 'Water'], answer: 2, why: 'About 71% of Earth is covered by water.' },
      { q: 'What makes day and night?', options: ['Earth spins', 'The Sun switches off', 'Clouds'], answer: 0, why: 'As Earth spins, your side turns towards the Sun and then away.' },
      { q: 'How many moons does Earth have?', options: ['None', 'One', 'Two'], answer: 1, why: 'Just one, and it is the only other world people have walked on.' },
    ],
    photo: { text: 'A true-colour view made from satellite pictures taken on one day.', credit: 'NASA/NOAA/GSFC/Suomi NPP/VIIRS/Norman Kuring' },
  },
  {
    id: 'moon', name: 'The Moon', tagline: 'Our neighbour in the night sky', sky: '#3A3F52', texture: 'moon', size: 0.72, tilt: 6,
    about: {
      starter: 'The Moon goes around Earth. It does not make its own light. It shines because the Sun lights it up.',
      explorer: 'The Moon seems to change shape because we see different amounts of its sunny side. Those shapes are called phases, and they repeat about every 29 and a half days.',
      expert: 'The Moon probably formed about 4.5 billion years ago, when a Mars-sized object hit the young Earth. It is tidally locked, so the same side always faces us.',
    },
    surface: { title: 'Fine grey powder', text: 'Moon dust is as soft as flour but sharp as tiny bits of glass. Astronauts said it smelled like burnt gunpowder.', zoom: [47, 38] },
    diameterKm: 3474, gravity: 0.166, yearDays: null, day: 'Sunrise to sunrise takes about 29 and a half Earth days', moons: 'None',
    temp: { low: -130, high: 120, text: 'About 120 °C in sunshine and −130 °C at night.' },
    spots: [
      { lon: 23.5, lat: 0.7, title: 'First footsteps', text: 'Neil Armstrong and Buzz Aldrin landed here in July 1969, in the Sea of Tranquillity.' },
      { lon: -11, lat: -43, title: 'Tycho crater', text: 'A crater 85 km wide with bright streaks around it. You can spot it with binoculars at full moon.' },
      { lon: -17, lat: 33, title: 'A sea with no water', text: 'The dark patches are called seas, but they are old lava that turned to rock.' },
    ],
    facts: [
      'Footprints on the Moon can last for millions of years, because there is no wind to blow them away.',
      'Twelve people walked on the Moon between 1969 and 1972.',
      'The Moon is drifting away from us by about 4 cm a year, as fast as your fingernails grow.',
    ],
    pack: 'You would need a spacesuit. Gravity is so weak that you could jump about six times higher.',
    quiz: [
      { q: 'Why does the Moon shine?', options: ['It is a star', 'Sunlight bounces off it', 'It is made of light'], answer: 1, why: 'The Moon is grey rock, lit up by the Sun.' },
      { q: 'What are the dark “seas” on the Moon?', options: ['Water', 'Shadows', 'Old lava'], answer: 2, why: 'Lava flowed out long ago and turned into dark rock.' },
      { q: 'Why do footprints last so long there?', options: ['No wind or rain', 'The ground is wet', 'Robots protect them'], answer: 0, why: 'The Moon has almost no air, so there is no weather.' },
    ],
    photo: { text: 'The side we always see from Earth, made from more than a thousand close-up photos.', credit: 'NASA/GSFC/Arizona State University' },
  },
  {
    id: 'mars', name: 'Mars', tagline: 'The rusty red planet', sky: '#B4683F', texture: 'mars', size: 0.98, tilt: 25,
    about: {
      starter: 'Mars is a cold, dusty desert. It looks red because its dust is full of rust, like an old bike left in the rain.',
      explorer: 'Rivers flowed on Mars billions of years ago. Today it is cold and dry, with ice at the poles. Robots called rovers are driving around there, looking for signs of old life.',
      expert: 'Mars’s atmosphere is less than 1% as thick as Earth’s and mostly carbon dioxide, so liquid water quickly freezes or boils away. Without a global magnetic field, much of its early air was lost to space.',
    },
    surface: { title: 'Rusty dust and rocks', text: 'The dust is as fine as talcum powder. Strong winds can blow it into storms that cover the whole planet.', zoom: [24, 57] },
    diameterKm: 6779, gravity: 0.38, yearDays: 687, day: '24 hours and 40 minutes', moons: 'Two: Phobos and Deimos',
    temp: { low: -125, high: 20, text: 'About −60 °C on average. A summer noon can reach a mild 20 °C.' },
    spots: [
      { lon: -134, lat: 18.6, title: 'Olympus Mons', text: 'The tallest volcano we know of. It is about two and a half times as high as Mount Everest.' },
      { lon: -65, lat: -11, title: 'Valles Marineris', text: 'A canyon so long that it would stretch right across the United States.' },
      { lon: 0, lat: 84, title: 'Ice cap', text: 'A cap of frozen water covers the north pole. In winter, frozen carbon dioxide falls on top of it.' },
    ],
    facts: [
      'Sunsets on Mars are blue.',
      'In 2021 a little helicopter called Ingenuity flew on Mars. It was the first powered flight on another planet.',
      'Mars’s moon Phobos is slowly getting closer. In about 50 million years it may break apart.',
    ],
    pack: 'The journey takes around seven months. You would need a heated suit and your own air.',
    quiz: [
      { q: 'Why is Mars red?', options: ['It is hot', 'Its dust has rust in it', 'It has red plants'], answer: 1, why: 'Iron in the dust has rusted.' },
      { q: 'What colour is a sunset on Mars?', options: ['Blue', 'Green', 'Red'], answer: 0, why: 'Fine dust in the air lets blue light through around the Sun.' },
      { q: 'What is Olympus Mons?', options: ['A rover', 'A moon', 'A huge volcano'], answer: 2, why: 'It is the tallest volcano we know of.' },
    ],
    photo: { text: 'Joined together from pictures by the Viking spacecraft. The white patch is the north polar ice cap.', credit: 'NASA/JPL/USGS' },
  },
  {
    id: 'jupiter', name: 'Jupiter', tagline: 'The largest planet, with a storm wider than Earth', sky: '#A8704A', texture: 'jupiter', size: 2.05, tilt: 3,
    about: {
      starter: 'Jupiter is the biggest planet. It is made of gas, so there is no ground to stand on. Its stripes are clouds.',
      explorer: 'All the other planets could fit inside Jupiter. Its Great Red Spot is a storm wider than Earth that people have been watching for more than 150 years.',
      expert: 'Jupiter has more than twice the mass of all the other planets combined. Deep inside, pressure turns hydrogen into a liquid metal, which drives the strongest magnetic field of any planet.',
    },
    surface: { title: 'Stripes of moving cloud', text: 'The light and dark stripes are clouds blowing in opposite directions, at hundreds of kilometres an hour.', zoom: [36, 61] },
    diameterKm: 139820, gravity: 2.53, yearDays: 4333, day: 'Just under 10 hours, the shortest of any planet', moons: '115 recognised, as of August 2026',
    temp: { low: -110, high: -110, text: 'About −110 °C at the cloud tops, and hotter than the Sun’s surface deep inside.' },
    spots: [
      { lon: -48, lat: -17, title: 'The Great Red Spot', text: 'A storm wider than Earth. It is slowly shrinking, and nobody is sure why.' },
      { lon: -20, lat: 14, title: 'Cloud stripes', text: 'Pale stripes are high clouds of frozen ammonia. Dark stripes are lower and warmer.' },
      { lon: 50, lat: 50, title: 'Lightning above the clouds', text: 'Jupiter has lightning far stronger than Earth’s, and most of it flashes near the poles.' },
    ],
    facts: [
      'Its moon Ganymede is the biggest moon in the solar system. It is bigger than Mercury.',
      'Another moon, Europa, probably hides a salty ocean under its ice.',
      'Jupiter has rings too, but they are thin and dusty, so they are hard to see.',
    ],
    pack: 'There is nowhere to land. You would sink into thicker and hotter gas.',
    quiz: [
      { q: 'What is the Great Red Spot?', options: ['A volcano', 'A storm', 'A lake'], answer: 1, why: 'It is a storm wider than Earth.' },
      { q: 'Could you stand on Jupiter?', options: ['Yes', 'Only at the poles', 'No, it has no solid ground'], answer: 2, why: 'Jupiter is mostly hydrogen and helium.' },
      { q: 'Which is the biggest planet?', options: ['Jupiter', 'Saturn', 'Earth'], answer: 0, why: 'About 11 Earths would fit side by side across Jupiter.' },
    ],
    photo: { text: 'Taken by the Juno spacecraft as it flew past in 2019.', credit: 'NASA/JPL-Caltech/SwRI/MSSS/Kevin M. Gill' },
  },
  {
    id: 'saturn', name: 'Saturn', tagline: 'The planet with the brightest rings', sky: '#B08D4C', texture: 'saturn', size: 1.55, tilt: 27,
    about: {
      starter: 'Saturn has beautiful rings. They look solid, but they are made of billions of pieces of ice and rock.',
      explorer: 'Some ring pieces are as small as sand and others are as big as a house. The rings are very wide, but in most places only about as tall as a three-storey building.',
      expert: 'Saturn is less dense than water. Data from the Cassini mission suggest the rings may be much younger than the planet, though scientists still debate their age.',
    },
    surface: { title: 'Soft, hazy gold', text: 'Saturn is a gas giant like Jupiter. A golden haze covers its stripes, so they look blurry.', zoom: [40, 40] },
    diameterKm: 116460, gravity: 1.07, yearDays: 10759, day: 'About 10 hours and 40 minutes', moons: '293 confirmed, as of August 2026, the most of any planet',
    temp: { low: -140, high: -140, text: 'About −140 °C at the cloud tops.' },
    spots: [
      { lon: 0, lat: 82, title: 'A six-sided storm', text: 'The clouds at the north pole make a hexagon. Each side is wider than Earth.' },
      { lon: 0, lat: 5, title: 'Fast winds', text: 'Winds here can blow at 1,800 km an hour, faster than many fighter jets.' },
    ],
    facts: [
      'Saturn is so light for its size that it would float in water, if you could find a big enough sea.',
      'Its moon Titan has rivers, rain and lakes, but they are made of liquid methane.',
      'The moon Enceladus sprays water from a hidden ocean out into space.',
    ],
    pack: 'There is no ground here either. The best view would be from one of its icy moons.',
    quiz: [
      { q: 'What are Saturn’s rings made of?', options: ['Ice and rock', 'Metal', 'Clouds'], answer: 0, why: 'They are billions of separate pieces, mostly water ice.' },
      { q: 'What shape is the storm at the north pole?', options: ['A star', 'A hexagon', 'A square'], answer: 1, why: 'It has six sides, each wider than Earth.' },
      { q: 'Which moon of Saturn has lakes?', options: ['Titan', 'Phobos', 'Europa'], answer: 0, why: 'Titan’s lakes are liquid methane, not water.' },
    ],
    photo: { text: 'Taken by the Cassini spacecraft, which circled Saturn for 13 years.', credit: 'NASA/JPL/Space Science Institute' },
  },
  {
    id: 'uranus', name: 'Uranus', tagline: 'The planet tipped on its side', sky: '#2F93A3', texture: 'uranus', size: 1.32, tilt: 98,
    about: {
      starter: 'Uranus is a pale blue-green planet. It is tipped right over, so it rolls around the Sun like a ball.',
      explorer: 'Something huge may have crashed into Uranus long ago and knocked it over. Because of the tilt, each pole gets 42 years of sunlight, then 42 years of darkness.',
      expert: 'Uranus is an ice giant. Under its hydrogen and helium sky lies a hot, dense fluid of water, ammonia and methane. Methane absorbs red light, which makes the planet look blue-green.',
    },
    surface: { title: 'Smooth, misty blue-green', text: 'A layer of haze hides most of the clouds. Methane gas gives the planet its colour.', zoom: [50, 50] },
    diameterKm: 50724, gravity: 0.89, yearDays: 30687, day: 'About 17 hours', moons: '29 recognised, many named after Shakespeare characters',
    temp: { low: -224, high: -195, text: 'It can drop to −224 °C, the coldest air of any planet.' },
    spots: [
      { lon: 0, lat: 60, title: 'A pole that faces the Sun', text: 'This end of Uranus can have daylight for 42 years without a break.' },
      { lon: 30, lat: 0, title: 'Smelly clouds', text: 'The cloud tops contain hydrogen sulphide, the gas that makes rotten eggs stink.' },
    ],
    facts: [
      'Uranus was the first planet found with a telescope, by William Herschel in 1781.',
      'Only one spacecraft has ever visited: Voyager 2, in 1986.',
      'Uranus has 13 known rings, but they are thin and dark.',
    ],
    pack: 'It would be bitterly cold, and the clouds smell of rotten eggs.',
    quiz: [
      { q: 'What is odd about Uranus?', options: ['It is square', 'It is tipped on its side', 'It has no clouds'], answer: 1, why: 'It is tilted by about 98 degrees.' },
      { q: 'What do its clouds smell like?', options: ['Flowers', 'Rotten eggs', 'Chocolate'], answer: 1, why: 'They contain hydrogen sulphide.' },
      { q: 'Which spacecraft has visited Uranus?', options: ['Voyager 2', 'Apollo 11', 'Cassini'], answer: 0, why: 'Voyager 2 flew past in 1986.' },
    ],
    photo: { text: 'Taken by Voyager 2 in 1986, the only spacecraft to have been there.', credit: 'NASA/JPL-Caltech' },
  },
  {
    id: 'neptune', name: 'Neptune', tagline: 'The farthest planet, and the windiest', sky: '#2748B5', texture: 'neptune', size: 1.3, tilt: 28,
    about: {
      starter: 'Neptune is the farthest planet from the Sun. It is dark, cold and very, very windy.',
      explorer: 'Winds on Neptune can blow at about 2,000 km an hour, the fastest in the solar system. It takes Neptune 165 Earth years to travel once around the Sun.',
      expert: 'Astronomers noticed that Uranus was drifting off its expected path, and used maths to predict where an unseen planet must be. In 1846 Neptune was found within one degree of that spot.',
    },
    surface: { title: 'Deep blue, streaked with white', text: 'The white streaks are clouds of frozen methane, floating high above the blue.', zoom: [53, 58] },
    diameterKm: 49244, gravity: 1.14, yearDays: 60190, day: 'About 16 hours', moons: '16 that we know of',
    temp: { low: -200, high: -200, text: 'About −200 °C. Sunlight there is around 900 times weaker than on Earth.' },
    spots: [
      { lon: 13, lat: -14, title: 'The Great Dark Spot', text: 'Voyager 2 saw this storm in 1989. By 1994 it had vanished, and new storms have come and gone since.' },
      { lon: -40, lat: 20, title: 'Super-fast winds', text: 'Winds here go faster than the speed of sound on Earth.' },
    ],
    facts: [
      'Neptune has finished only one full trip around the Sun since it was found. That was in 2011.',
      'Its big moon Triton goes around the wrong way and has geysers that shoot out nitrogen.',
      'You cannot see Neptune without binoculars or a telescope.',
    ],
    pack: 'It is a very long trip. Voyager 2 took 12 years to get here.',
    quiz: [
      { q: 'Which planet is farthest from the Sun?', options: ['Saturn', 'Uranus', 'Neptune'], answer: 2, why: 'It is about 30 times farther from the Sun than we are.' },
      { q: 'How was Neptune first tracked down?', options: ['With maths', 'By a rover', 'By accident'], answer: 0, why: 'Astronomers worked out where it should be, then looked.' },
      { q: 'What is Neptune famous for?', options: ['Rivers', 'Very fast winds', 'Red dust'], answer: 1, why: 'Its winds are the fastest in the solar system.' },
    ],
    photo: { text: 'Taken by Voyager 2 in 1989, with the blue made stronger. Neptune’s real colour is much paler.', credit: 'NASA/JPL' },
  },
];

export const worldById = (id: string) => WORLDS.find((w) => w.id === id);

export const LEVELS: { id: Level; name: string; ages: string }[] = [
  { id: 'starter', name: 'Starter', ages: 'ages 5 to 8' },
  { id: 'explorer', name: 'Explorer', ages: 'ages 9 to 12' },
  { id: 'expert', name: 'Expert', ages: 'ages 13 and up' },
];
