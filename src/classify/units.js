const units = new Map();
function define(kind, scale, aliases) {
  for (const alias of aliases.split(' ')) units.set(alias, { kind, scale });
}
define('time', 0.001, 'ms millisecond milliseconds');
define('time', 1, 's sec secs second seconds');
define('time', 60, 'min mins minute minutes');
define('time', 3600, 'h hr hrs hour hours');
define('time', 86400, 'd day days');
define('time', 604800, 'week weeks');
define('size', 1, 'b byte bytes');
for (const [i, prefix] of ['k','m','g','t'].entries()) {
  define('size', 1000 ** (i+1), prefix + 'b');
  define('size', 1024 ** (i+1), prefix + 'ib');
}
define('usd', 1, '$ usd dollar dollars');
define('usd', 0.01, 'cent cents');
define('eur', 1, '€ eur euro euros');
define('gbp', 1, '£ gbp pounds pound');
define('inr', 1, '₹ inr rupee rupees');
define('percent', 1, '% percent');
const words = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
const numbers = String.raw`(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+|${words.join('|')}`;
const pattern = new RegExp(
  String.raw`(?<![\w.])([$€£₹]?\s*)(${numbers})( and a half| third of an?)?(?:[\s-]*([a-z]+|%))?`, 'gi');

function quantities(text) {
  const out = [];
  for (const [match, prefix, num, fraction, suffix] of text.toLowerCase().matchAll(pattern)) {
    const n = words.includes(num) ? words.indexOf(num) : Number(num.replaceAll(',', ''));
    const value = !fraction ? n : fraction.includes('third') ? n / 3 : n + 0.5;
    const symbol = prefix.trim();
    const unit = units.get(symbol || suffix);
    // Count nouns stay separate so that e.g. 2 files and 3 users never collide.
    const kind = unit?.kind ?? 'count:' + (suffix ?? '').replace(/s$/, '');
    out.push({ kind, base: value * (unit?.scale ?? 1),
      text: (symbol && suffix ? match.slice(0,-suffix.length) : match).trim() });
  }
  return out;
}

export function valueChange(request, ticket) {
  const original = quantities(request);
  for (const q of quantities(ticket)) {
    const candidates = original.filter(x => x.kind === q.kind);
    if (!candidates.length || candidates.some(x => Math.abs(x.base - q.base) <=
      Number.EPSILON * Math.max(1, q.base, x.base))) continue;
    return { request: candidates.map(x => x.text).join(' or '), ticket: q.text };
  }
}
