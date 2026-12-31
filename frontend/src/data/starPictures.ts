/** Stories and facts for the playable star pictures. Star positions live in data/sky.json. */
export interface StarPicture { id: string; name: string; nick: string; story: string; fact: string }

export const PICTURES: StarPicture[] = [
  { id: 'Ori', name: 'Orion', nick: 'The Hunter', story: 'Orion was a giant hunter in Greek stories. The three stars in a row are his belt.', fact: 'Betelgeuse, the reddish star at his shoulder, is so big that in the Sun’s place it would swallow Mars.' },
  { id: 'UMa', name: 'The Big Dipper', nick: 'Part of Ursa Major, the Great Bear', story: 'Seven bright stars make a giant spoon. In India they are the Saptarishi, the seven wise sages.', fact: 'The two stars at the end of the spoon point to Polaris, the North Star.' },
  { id: 'UMi', name: 'Ursa Minor', nick: 'The Little Bear', story: 'The little bear follows the great bear around the sky. Its tail ends at the North Star.', fact: 'Polaris hardly moves all night, so sailors have used it to find north.' },
  { id: 'Cas', name: 'Cassiopeia', nick: 'The Queen', story: 'Queen Cassiopeia boasted too much, so she was put on a throne that turns upside down each night.', fact: 'Look for a big W. Later in the night it can look like an M.' },
  { id: 'Leo', name: 'Leo', nick: 'The Lion', story: 'This is the lion that the hero Hercules had to fight. A backwards question mark makes its mane.', fact: 'Regulus, the lion’s heart, spins so fast that it is squashed like an egg.' },
  { id: 'Sco', name: 'Scorpius', nick: 'The Scorpion', story: 'In Greek stories this scorpion stung Orion. Now they are never up in the sky together for long.', fact: 'The red star Antares means “rival of Mars”, because the two look so alike.' },
  { id: 'Cyg', name: 'Cygnus', nick: 'The Swan', story: 'A swan with a long neck flies along the Milky Way with its wings open.', fact: 'Its tail star, Deneb, is one of the farthest stars you can see easily with your own eyes.' },
  { id: 'Lyr', name: 'Lyra', nick: 'The Harp', story: 'This little harp belonged to Orpheus. His music was so lovely that even rocks came to listen.', fact: 'In about 12,000 years, Vega will be our bright star near the north pole of the sky.' },
  { id: 'Aql', name: 'Aquila', nick: 'The Eagle', story: 'The eagle carried thunderbolts for Zeus, king of the Greek gods.', fact: 'Its bright star, Altair, spins once in about 9 hours. Our Sun takes nearly a month.' },
  { id: 'Tau', name: 'Taurus', nick: 'The Bull', story: 'The bull charges at Orion with two long horns. Its red eye is the star Aldebaran.', fact: 'Look nearby for the Pleiades, a tiny cluster called the Seven Sisters.' },
  { id: 'Gem', name: 'Gemini', nick: 'The Twins', story: 'Castor and Pollux were twin brothers who never wanted to be apart.', fact: 'Castor looks like one star, but it is really six stars dancing around each other.' },
  { id: 'CMa', name: 'Canis Major', nick: 'The Great Dog', story: 'Orion’s loyal hunting dog runs behind him across the sky.', fact: 'Its star Sirius is the brightest star in the whole night sky.' },
  { id: 'Cru', name: 'Crux', nick: 'The Southern Cross', story: 'Four stars make a cross that has guided travellers in the south for thousands of years.', fact: 'It is the smallest constellation, and it is on the flags of Australia, Brazil and New Zealand.' },
  { id: 'Peg', name: 'Pegasus', nick: 'The Winged Horse', story: 'Pegasus was a white horse who could fly. The big square is his body.', fact: 'The first planet found around a star like our Sun is in this constellation.' },
  { id: 'And', name: 'Andromeda', nick: 'The Princess', story: 'Princess Andromeda was chained to a rock by the sea until the hero Perseus rescued her.', fact: 'The Andromeda Galaxy is here. Its light left 2.5 million years ago.' },
  { id: 'Sgr', name: 'Sagittarius', nick: 'The Archer', story: 'The archer is half man, half horse. Its brightest stars look just like a teapot.', fact: 'The centre of our galaxy is this way, just past the teapot’s spout.' },
  { id: 'Per', name: 'Perseus', nick: 'The Hero', story: 'Perseus flew on winged sandals and saved Andromeda from a sea monster.', fact: 'The star Algol seems to wink. It dims every three days, when another star passes in front.' },
  { id: 'Boo', name: 'Boötes', nick: 'The Herdsman', story: 'Boötes follows the Great Bear around the sky. His stars look like a big kite.', fact: 'Follow the curve of the Big Dipper’s handle and you will “arc to Arcturus”, his bright orange star.' },
  { id: 'Cen', name: 'Centaurus', nick: 'The Centaur', story: 'The centaur Chiron was half man, half horse, and a wise and kind teacher.', fact: 'Its brightest star, Alpha Centauri, is part of the closest star family to our Sun.' },
  { id: 'Gru', name: 'Grus', nick: 'The Crane', story: 'A long-necked water bird stands in the southern sky.', fact: 'Dutch sailors helped to draw this one about 400 years ago.' },
  { id: 'Del', name: 'Delphinus', nick: 'The Dolphin', story: 'A dolphin saved the singer Arion from drowning, and was given a place in the stars.', fact: 'It is tiny and faint, but it really does look like a leaping dolphin.' },
];
export const pictureById = (id: string) => PICTURES.find((p) => p.id === id)!;
