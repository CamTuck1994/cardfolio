// Which TCGplayer categories (games) the catalogue and the price job cover. [slug, regex on TCGCSV's category name]
module.exports = [
  ['pokemon', /^pokemon$/i], ['pokemon-japan', /^pokemon japan$/i], ['cyberpunk', /cyberpunk/i], ['lorcana', /lorcana/i],
  ['onepiece', /^one piece card game$/i], ['fab', /flesh (and|&) blood/i], ['dbs-fusion', /dragon ball super.*fusion/i], ['dbs-ccg', /^dragon ball super ccg$/i],
  ['mtg', /^magic$/i], ['yugioh', /^yu-?gi-?oh$/i], ['digimon', /^digimon card game$/i], ['swu', /^star wars unlimited$/i]
];
