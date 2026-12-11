// Matches TCGplayer set (group) names to set logos from free sources. Pure functions, unit tested in tests/logos.spec.js.
// A wrong logo is worse than none, so matches must be exact on a code or on a cleaned-up name.
const STOP = new Set(['pokemon', 'tcg', 'card', 'game', 'expansion', 'the', 'and', 'of', 'set']);
const alnum = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const words = (s) => String(s || '').toLowerCase().replace(/&/g, ' and ').split(/[^a-z0-9]+/).filter((w) => w && !STOP.has(w));
const cleanName = (s) => words(s).join(' ');
const afterColon = (n) => (n.includes(':') ? n.slice(n.indexOf(':') + 1) : n);
const codeOf = (n) => (n.includes(':') ? alnum(n.slice(0, n.indexOf(':'))) : '');

// Pokemon: sets = [{ id, name, logo }] from TCGdex ("logo" has no file extension).
function pokemon(group, sets, opts) {
  const useCodes = !opts || opts.codes !== false;      // Japanese set codes are not the English ids, so they are only matched by name
  const code = useCodes ? codeOf(group.name) : '', abbr = useCodes ? alnum(group.abbreviation) : '', nm = cleanName(afterColon(group.name)), full = cleanName(group.name);
  const byCode = sets.filter((s) => s.logo && (code && alnum(s.id) === code || abbr && alnum(s.id) === abbr));
  if (byCode.length === 1) return { url: byCode[0].logo + '.png', mono: 0 };
  const byName = sets.filter((s) => s.logo && nm && (cleanName(s.name) === nm || cleanName(s.name) === full));
  if (byName.length === 1) return { url: byName[0].logo + '.png', mono: 0 };
  return null;
}
// Magic: sets = [{ code, name, icon_svg_uri }] from Scryfall.
function magic(group, sets) {
  const abbr = alnum(group.abbreviation), full = cleanName(group.name);
  const byCode = sets.filter((s) => abbr && alnum(s.code) === abbr && s.icon_svg_uri);
  const byName = sets.filter((s) => cleanName(s.name) === full && s.icon_svg_uri);
  const hit = byName.length === 1 ? byName[0] : byCode.length === 1 && (!byName.length) ? byCode[0] : null;
  return hit ? { url: hit.icon_svg_uri, mono: 1 } : null;
}
module.exports = { pokemon, magic, cleanName, alnum };
