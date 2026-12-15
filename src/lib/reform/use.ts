import type { Prop } from './types'

/**
 * Cara memakai produk jadi, ditampilkan di langkah terakhir. `prop` adalah benda yang ikut
 * digambar di model 3D (mis. tisu di kotak tisu), `butuh` barang yang perlu disiapkan pengguna.
 */
export type Use = { teks: string[]; butuh?: string[]; tips?: string; prop?: Prop }

export const USE: Record<string, Use> = {
  pot_gantung_botol: {
    teks: [
      'Hang the loop on a strong hook or nail where the plants get a few hours of sun.',
      'Water the top bottle slowly: the extra water drips through the holes into the ones below.',
      'Turn the planter a quarter turn every week so all sides grow evenly.',
    ],
    butuh: ['Wall hook or nail'],
  },
  tempat_pensil_botol: {
    teks: [
      'Put it on your desk and stand pens, pencils and a ruler inside.',
      'Keep scissors point-down. Empty it and wipe it out once a month.',
    ],
  },
  tempat_makan_burung: {
    teks: [
      'Hang it from a branch about 1.5 m up, away from where cats can jump.',
      'Top up the seed every few days and keep it below the windows.',
      'Rinse it out every two weeks so the seed does not go mouldy.',
    ],
  },
  penyiram_tanaman: {
    teks: [
      'Tip it over the soil and squeeze gently: water sprinkles out of the cap holes.',
      'Refill it from the tap and screw the cap back on.',
    ],
  },
  pengganjal_pintu: {
    teks: [
      'Stand it against the open door, on the floor at the bottom corner.',
      'Carry it by the rope handle. It is heavy, so lift with your legs.',
    ],
  },
  ecobrick: {
    teks: [
      'Weigh it: a good 600 ml ecobrick weighs at least 200 g.',
      'Collect several of the same size to build a stool, bench or garden edge.',
      'Write the date and weight on the side with a marker.',
    ],
  },
  bangku_ecobrick: {
    teks: [
      'Sit straight down on the middle of the seat; it holds an adult.',
      'Keep it indoors or under cover so the cardboard seat stays dry.',
    ],
  },
  pot_bibit_gelas: {
    teks: [
      'Set it on a saucer by a bright window.',
      'Water when the top of the soil feels dry. Move the seedling to a bigger pot when it has 4 to 6 leaves.',
    ],
  },
  terarium_toples: {
    teks: [
      'Keep it in bright light, but out of hot direct sun.',
      'Give it one or two spoons of water a week. The gravel layer catches any extra.',
    ],
  },
  vas_lilit_tali: {
    teks: [
      'Fill the jar with water to below the rope and add fresh flowers or dried grasses.',
      'Change the water every two days. Dry the rope if it gets wet.',
    ],
    prop: 'bunga',
  },
  lilin_toples: {
    teks: [
      'Trim the wick to 1 cm before each use and light it on a heatproof surface.',
      'Burn it for no more than 3 hours at a time. Never leave it alone.',
    ],
  },
  tempat_pensil_kaleng: {
    teks: [
      'Sort it: pencils in one tin, pens in another, scissors and a ruler in the third.',
      'The rope bow is your handle when you carry it.',
    ],
  },
  celengan_kaleng: {
    teks: [
      'Drop coins and folded notes through the slot.',
      'When it is full, lift the cardboard lid off to count your savings.',
    ],
    prop: 'koin',
  },
  pot_gantung_kaleng: {
    teks: [
      'Hang it on a hook by a sunny window and put a saucer below to catch drips.',
      'Water until it drips from the holes, then let the top of the soil dry out.',
    ],
  },
  rak_buku_kardus: {
    teks: [
      'Stand magazines, notebooks or folders inside, spines facing out.',
      'The low front lets you read the spines; keep the heaviest ones at the back.',
    ],
    prop: 'majalah',
  },
  kotak_organizer_box: {
    teks: [
      'Put it in a drawer or on a shelf and sort small things into the sections.',
      'Socks, chargers, stationery or make-up all fit. Label each section with a marker.',
    ],
    prop: 'barang',
  },
  kotak_tisu: {
    teks: [
      'Open the bottom flaps you glued least, or cut the base open on three sides to make a lid.',
      'Put a pack of tissues inside and pull the first tissue up through the slot.',
      'Close the base again with tape. Each tissue you pull out brings the next one up.',
    ],
    butuh: ['Pack of tissues'],
    tips: 'Soft packs that fold into each other work best.',
    prop: 'tisu',
  },
  keranjang_mainan: {
    teks: [
      'Put it on the floor of the play area and toss toys straight in.',
      'Carry it by the two hand holes. Do not overfill it; keep it lighter than 5 kg.',
    ],
    prop: 'mainan',
  },
  rumah_burung_karton: {
    teks: [
      'Hang it from a tree branch, at least 2 m up, with the door facing away from the wind.',
      'Put a little dry grass inside. Check it after rain; it lasts one season.',
    ],
  },
  dudukan_hp_karton: {
    teks: [
      'Lower your phone into the cradle, screen facing you, and push it down onto the plug waiting on the floor.',
      'The cable runs out of the back slot to the wall socket, so nothing hangs over the front.',
      'Keep it by your bed or on your desk: the screen leans at a reading angle while it charges.',
    ],
    butuh: ['Phone', 'Charging cable'],
    prop: 'hp',
  },
  pot_bibit_karton: {
    teks: [
      'Set it on a tray by a window. The waxed carton holds up to watering for months.',
      'When the plant outgrows it, tear the carton away and plant the root ball.',
    ],
  },
  pot_swasiram_botol: {
    teks: [
      'Keep the bottom part topped up with water. The rope wick pulls it up to the roots.',
      'Refill when the water drops below the wick, about once a week.',
    ],
  },
  pot_jendela_botol: {
    teks: [
      'Hang it by the neck loop on a window latch or a hook on a fence.',
      'Water through the window; extra water drains from the holes below.',
    ],
  },
  irigasi_tetes_botol: {
    teks: [
      'Bury it next to the plant up to the neck, with the holes facing the roots.',
      'Fill it through the neck. It slowly waters the roots for a day or two.',
    ],
  },
  celengan_botol: {
    teks: [
      'Drop coins through the slot in the side.',
      'To empty it, unscrew the cap and tip the coins out through the neck.',
    ],
    prop: 'koin',
  },
  lampu_botol: {
    teks: [
      'Switch the lights on at the battery box through the cable hole.',
      'Use it as a night light on a shelf. Turn it off when you leave the room to save the batteries.',
    ],
  },
  tempat_sikat_botol: {
    teks: [
      'Stand toothbrushes and toothpaste inside, heads up.',
      'Water drains out of the bottom holes; rinse it out every week.',
    ],
    prop: 'sikat',
  },
  lonceng_tutup: {
    teks: [
      'Hang it by the window or on a porch where a breeze can move it.',
      'Shorten the rope if the caps knock too loudly.',
    ],
  },
  papan_nama_tutup: {
    teks: [
      'Stick it to a bedroom door with double-sided tape, or prop it on a shelf.',
      'Use one cap per letter; add a cap if the name is longer.',
    ],
  },
  lentera_kaleng: {
    teks: [
      'Put a tea light inside and light it with a long lighter.',
      'Hang it or set it on a table in a dark room: the holes throw dots of light on the walls.',
      'The tin gets hot. Lift it by the rope only.',
    ],
  },
  pot_herbal_kaleng: {
    teks: [
      'Put it on a sunny windowsill near the kitchen.',
      'Pick the top leaves first so the plant grows bushy.',
    ],
  },
  tempat_makan_burung_kaleng: {
    teks: [
      'Hang it from a branch so the tin hangs level.',
      'Fill it halfway with seed and clean it every two weeks.',
    ],
  },
  tempat_alat_makan_kaleng: {
    teks: [
      'Put forks in one tin and spoons in the other, handles up.',
      'Keep it by the dining table. Wash the tins when they get crumbs.',
    ],
  },
  organizer_meja_kaleng: {
    teks: [
      'Pens in the small tins, clips, erasers and tape in the space around them.',
      'Keep it at the front of your desk so you can reach everything.',
    ],
    prop: 'barang',
  },
  rumah_kucing_kardus: {
    teks: [
      'Put an old towel or cushion inside and set it in a quiet corner.',
      'Leave it there for a day: cats explore new boxes on their own.',
    ],
    butuh: ['Old towel or cushion'],
  },
  kotak_kabel_kardus: {
    teks: [
      'Put the power strip inside and pass its cable out through a back hole.',
      'Plug in your chargers and lead each cable out through the other holes.',
      'Keep the box on the floor, away from water, and do not cover the power strip with anything else.',
    ],
    prop: 'kabel',
  },
  celengan_kardus: {
    teks: [
      'Drop coins and notes through the slot on top.',
      'When it is full, cut the bottom open to count your savings, then tape it closed again.',
    ],
    prop: 'koin',
  },
  keranjang_sepatu: {
    teks: [
      'Store shoes, scarves or winter gloves inside and slide it under the bed.',
      'Pull it out by the hand holes at each end.',
    ],
    prop: 'barang',
  },
  organizer_laci_kardus: {
    teks: [
      'Slide it into a drawer and roll socks or underwear into the sections.',
      'It works just as well for pens, cables and small tools.',
    ],
    prop: 'barang',
  },
  tempat_makan_burung_karton: {
    teks: [
      'Hang it from a branch and fill it with seed to below the windows.',
      'Replace it after a few months once the carton softens.',
    ],
  },
  tempat_pensil_karton: {
    teks: ['Stand pens and pencils inside on your desk.', 'Wipe it with a damp cloth; the carton is waterproof.'],
  },
  pot_gantung_karton: {
    teks: [
      'Hang it from a hook with a saucer below.',
      'Water through the side opening until it drips from the holes.',
    ],
  },
  rak_bibit_gelas: {
    teks: [
      'Carry all three seedlings to the sun together by the cardboard strip.',
      'Water each cup until it drips; keep the strip dry.',
    ],
  },
  pot_gantung_gelas: {
    teks: [
      'Hang it from a curtain rail or a hook by the window.',
      'Water a little at a time so it does not drip on the floor.',
    ],
  },
  lampu_toples: {
    teks: [
      'Switch the lights on and hang the jar by its rope or stand it on a shelf.',
      'Lovely as a night light or on a balcony.',
    ],
  },
  tempat_pensil_toples: {
    teks: ['Put pens, brushes or make-up brushes inside.', 'The rope gives a good grip; keep it on a flat surface.'],
  },
  kebun_herbal_toples: {
    teks: [
      'Keep it on a bright kitchen windowsill.',
      'Water sparingly; there is no drainage, so the soil should feel only slightly damp.',
    ],
  },
  botol_sensori: {
    teks: [
      'Shake it, then watch the glitter drift down. It helps children calm down.',
      'Check the cap is glued tight before handing it to a child.',
    ],
  },
  marakas_botol: {
    teks: ['Shake it to the beat of a song.', 'Make two with different fillings for two different sounds.'],
  },
  egrang_kaleng: {
    teks: [
      'Stand one foot on each tin and hold the rope loops tight in your hands.',
      'Lift the tin with the rope as you step. Use them on flat ground, with an adult nearby.',
    ],
  },
  lilin_kaleng: {
    teks: [
      'Light the wick on a heatproof surface.',
      'The tin gets hot: let it cool before moving it. Never leave it burning alone.',
    ],
  },
  tempat_spatula_kaleng: {
    teks: [
      'Stand spatulas, ladles and wooden spoons inside by the stove.',
      'Keep it away from the flame so the rope does not burn.',
    ],
    prop: 'sikat',
  },
  organizer_meja_kardus: {
    teks: [
      'Put notes and pens in one box, chargers and earphones in the other.',
      'Keep it on your desk or bedside table.',
    ],
    prop: 'barang',
  },
  meja_samping_kardus: {
    teks: [
      'Put it next to your bed: a lamp or a glass on top, books on the shelf inside.',
      'Keep drinks on a coaster; cardboard does not like water.',
      'It holds light things only, up to about 5 kg.',
    ],
    prop: 'majalah',
  },
  bingkai_foto_kardus: {
    teks: [
      'Slide a photo in through the open top so it shows through the window.',
      'Prop it on a shelf, or tape a loop of rope to the back to hang it.',
    ],
    butuh: ['Photo, 10 × 15 cm'],
    prop: 'foto',
  },
  laci_karton: {
    teks: [
      'Sort buttons, clips, screws or hair ties into the two compartments.',
      'Stack two sets for more space.',
    ],
    prop: 'barang',
  },
  toples_dapur: {
    teks: [
      'Fill it with rice, beans, pasta or snacks and close the lid tight.',
      'Write what is inside and the date on the painted label with a marker.',
    ],
  },
  pion_tutup: {
    teks: [
      'Draw a checkers board or a tic-tac-toe grid on cardboard.',
      'Each player takes one colour of caps. Keep them in a jar when you are done.',
    ],
  },
  tempat_pensil_tabung: {
    teks: [
      'Tall pens and pencils go in the tall rolls; scissors and highlighters in the short one.',
      'Paper rolls are not waterproof: keep drinks away from it.',
    ],
  },
  pot_bibit_tabung: {
    teks: [
      'Keep the tray by a sunny window and mist the soil every day.',
      'When seedlings are about 8 cm tall, plant each roll straight into the garden. The paper rots away in the soil.',
    ],
  },
  pembatas_buku_koran: {
    teks: [
      'Slip it between the pages where you stop reading, with the tassel sticking out at the top.',
      'Make a set with different headlines and give them away as gifts.',
    ],
    prop: 'majalah',
  },
  buku_catatan: {
    teks: [
      'Use it for shopping lists, to-do lists or sketches. Write on the blank side.',
      'When it is full, untie the rope, add new pages and tie it again.',
    ],
  },
  garland_foto: {
    teks: [
      'Tie each end of the rope to a nail or tape it to the wall.',
      'Clip photos, postcards or notes to the cards with tape or small pegs.',
    ],
    butuh: ['Photos or postcards'],
    prop: 'foto',
  },
  organizer_kabel_tabung: {
    teks: [
      'Wrap each cable loosely around three fingers, then push the coil into a roll.',
      'Leave the plug end sticking out so you know which cable it is.',
      'Slide the box into a drawer or onto a shelf.',
    ],
    butuh: ['Cables and chargers'],
    prop: 'kabel',
  },
  organizer_campuran: {
    teks: [
      'Pens and pencils in the tins, rulers and highlighters in the paper rolls.',
      'Use the space between them for sticky notes and clips.',
    ],
    prop: 'barang',
  },
  pot_kaleng_tutup: {
    teks: [
      'Set it on a saucer on a sunny windowsill.',
      'Water a little once a week; succulents rot if they sit in water.',
    ],
  },
  rak_bumbu_kaleng: {
    teks: [
      'Hang the rope loop on a nail near the stove, tins facing out.',
      'Stand small spice jars or sachets in each tin, tallest in the middle.',
    ],
    butuh: ['Spice jars or sachets', 'Nail on the wall'],
    prop: 'bumbu',
  },
  kantong_cas_botol: {
    teks: [
      'Slide the hanger hole over the charger plug, then push the plug into the wall socket.',
      'Connect the cable to your phone and put the phone in the pocket, screen facing out.',
      'The phone sits off the floor while it charges, with the cable coiled in the pocket.',
    ],
    butuh: ['Phone', 'Charger and cable'],
    prop: 'hp',
  },
  tatakan_tutup: {
    teks: [
      'Put your cup or glass on the flat side.',
      'Wipe it with a damp cloth when it gets wet.',
    ],
    butuh: ['A cup or glass'],
    prop: 'gelas',
  },
  tempat_remot_kardus: {
    teks: [
      'Stand the TV, air-con and fan remotes in the sections, buttons facing you.',
      'Keep it on the coffee table or the arm of the sofa so nobody loses a remote again.',
    ],
    butuh: ['Remote controls'],
  },
  lampu_tabung: {
    teks: [
      'Switch the fairy lights on and stand the roll on a shelf in a dark room.',
      'The holes throw small stars of light on the wall. Switch it off before you sleep to save the batteries.',
    ],
  },
  celengan_tabung: {
    teks: [
      'Drop coins through the slot in the lid.',
      'When it is full, cut the bottom circle off, count your coins and glue on a new one.',
    ],
    prop: 'koin',
  },
  bowling_botol: {
    teks: [
      'Set the pins up in a triangle on a flat floor.',
      'Stand 2 to 3 m back and roll a soft ball at them. Count the pins you knock down.',
      'Take turns: each player gets two rolls.',
    ],
    butuh: ['Soft ball'],
    prop: 'mainan',
  },
  hotel_serangga: {
    teks: [
      'Hang it on a fence or tree in a sunny, sheltered spot, about 1 m off the ground.',
      'Tilt it slightly forward so rain runs off the open front.',
      'Leave it alone through the winter: bees may be sleeping inside.',
    ],
    butuh: ['Fence post or branch'],
  },
  lonceng_angin_kaleng: {
    teks: [
      'Hang it under a roof edge or from a branch where the wind can reach it.',
      'Move the tins closer together if they do not ring, further apart if they are too loud.',
    ],
    butuh: ['Hook or branch'],
  },
  drum_kaleng: {
    teks: [
      'Hang the strap across your body so the drum sits at your hip.',
      'Beat the drum skin with two pencils, rubber end down, for a softer sound.',
      'Try tapping the side and the rim too: each part makes a different note.',
    ],
    butuh: ['Two pencils'],
  },
  tempat_minum_burung: {
    teks: [
      'Hang it from a branch at least 1.5 m up, near a bush where birds can hide.',
      'Change the water every two days and scrub the tin once a week.',
    ],
    butuh: ['Branch or hook'],
  },
  lempar_cincin_botol: {
    teks: [
      'Stand two big steps back and throw the rings one at a time.',
      'A ring on the middle bottle scores 5, on the others 1. Highest score after three rounds wins.',
    ],
  },
  penyangga_buku_kaleng: {
    teks: [
      'Put one tin at each end of a row of books on a shelf.',
      'Push them in until the books stand up straight.',
    ],
  },
  pot_gantung_toples: {
    teks: [
      'Stand it on a bright windowsill, away from strong midday sun.',
      'Water a little at a time: stop when the stones at the bottom look wet.',
      'Let the plant trail over the rope collar as it grows.',
    ],
  },
  tempat_kuas_gelas: {
    teks: [
      'Stand brushes handle-down in the beads, bristles up, so they dry in shape.',
      'Wash the brushes weekly and let them dry before putting them back.',
    ],
  },
  rak_dinding_kaleng: {
    teks: [
      'Keep it on a desk or shelf: one tin for pens, one for tape and glue, one for scissors.',
      'Put heavy things in the middle tin so the caddy does not tip.',
    ],
  },
  baki_surat_kardus: {
    teks: [
      'Put it on your desk with the low sides facing you.',
      'Use the top tray for new letters and the bottom one for things you have dealt with.',
    ],
    prop: 'majalah',
  },
  menara_herbal_kaleng: {
    teks: [
      'Stand it on a sunny windowsill on a saucer to catch the drips.',
      'Water the top tin first: the extra soaks down into the big tin.',
      'Pick leaves from the top of each herb so it grows bushy.',
    ],
  },
}
