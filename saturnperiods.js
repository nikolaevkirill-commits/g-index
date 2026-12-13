'use strict';
// Apparent geocentric Lahiri sidereal Saturn. The first row establishes the
// initial sign; later rows are [Swiss Unix second, sign, DE440s minus Swiss
// in seconds]. Aries = 0. The last column describes agreement between models.
// Regenerate with tools/public/build saturn crossings.py and JPL DE440s.
(function () {
const entries = [
  [-2587680000, 3, 0],
  [-2537426167, 4, -10],
  [-2469588385, 5, -50],
  [-2400472085, 6, -26],
  [-2390200919, 5, 43],
  [-2377219391, 6, -18],
  [-2307291006, 7, 14],
  [-2235984015, 8, 7],
  [-2229171937, 7, 19],
  [-2212913352, 8, 4],
  [-2142337317, 9, 55],
  [-2126306805, 8, -86],
  [-2119239094, 9, 76],
  [-2048192137, 10, 3],
  [-1978742788, 11, 6],
  [-1963979868, 10, -18],
  [-1955753804, 11, 16],
  [-1908660380, 0, -47],
  [-1903924547, 11, 36],
  [-1886814797, 0, -30],
  [-1819340493, 1, -51],
  [-1752444553, 2, -16],
  [-1685669027, 3, 36],
  [-1618522993, 4, 3],
  [-1603199811, 3, 27],
  [-1596239704, 4, -60],
  [-1550189282, 5, -61],
  [-1541696150, 4, 42],
  [-1527346386, 5, -10],
  [-1458402944, 6, -29],
  [-1388521412, 7, 15],
  [-1377062919, 6, 6],
  [-1365045954, 7, 5],
  [-1294464138, 8, -22],
  [-1222050231, 9, -45],
  [-1218289341, 8, 75],
  [-1199869032, 9, -14],
  [-1129704028, 10, -14],
  [-1113971440, 9, 56],
  [-1106663899, 10, -28],
  [-1036547933, 11, 23],
  [-968223806, 0, 46],
  [-900587911, 1, 30],
  [-885142330, 0, 58],
  [-878279788, 1, -106],
  [-833366958, 2, -42],
  [-821846395, 1, 78],
  [-810743218, 2, -52],
  [-766062713, 3, -45],
  [-758229053, 2, 49],
  [-743692656, 3, -18],
  [-676396681, 4, -31],
  [-608513308, 5, -9],
  [-539603338, 6, -3],
  [-526677385, 5, -20],
  [-516389461, 6, 23],
  [-446145682, 7, 7],
  [-375384808, 8, -21],
  [-365540610, 7, 74],
  [-351871146, 8, -35],
  [-281251624, 9, 4],
  [-261558193, 8, -191],
  [-259815018, 9, 213],
  [-187091485, 10, -46],
  [-117765561, 11, -24],
  [-99768958, 10, 87],
  [-95745100, 11, -59],
  [-48636847, 0, 6],
  [-39730876, 11, -18],
  [-25883936, 0, -5],
  [41662377, 1, -7],
  [108568171, 2, 7],
  [175345888, 3, 14],
  [242459128, 4, 5],
  [310506428, 5, -67],
  [321924985, 4, 75],
  [333518431, 5, -68],
  [402714045, 6, -26],
  [472447111, 7, -23],
  [486421470, 6, 24],
  [495762059, 7, 3],
  [566688162, 8, 2],
  [637965271, 9, 51],
  [645882201, 8, -37],
  [661203455, 9, 33],
  [731336471, 10, 24],
  [750667005, 9, -116],
  [752888076, 10, 136],
  [802069170, 11, 51],
  [808000386, 10, -60],
  [824474962, 11, 35],
  [892798568, 0, 14],
  [960319713, 1, 0],
  [1027392082, 2, -96],
  [1042014036, 1, 114],
  [1049726576, 2, -50],
  [1094425474, 3, -29],
  [1105608827, 2, 38],
  [1117072388, 3, 5],
  [1162345436, 4, -24],
  [1168432331, 3, 20],
  [1184541382, 4, -26],
  [1252521063, 5, -17],
  [1321332158, 6, -33],
  [1337130170, 5, 38],
  [1344050316, 6, -34],
  [1414941890, 7, -5],
  [1485439266, 8, 5],
  [1498000072, 7, 28],
  [1509011905, 8, -18],
  [1579840008, 9, -15],
  [1651199013, 10, 9],
  [1657617441, 9, 39],
  [1673958870, 10, -16],
  [1743264881, 11, 28],
  [1811980695, 0, -1],
  [1823996534, 11, -5],
  [1834926855, 0, -18],
  [1880867049, 1, -129],
  [1885893645, 0, 123],
  [1902627518, 1, -50],
  [1969565469, 2, -15],
  [2036357626, 3, -42],
  [2103462405, 4, -26],
  [2171359609, 5, -85],
  [2185630396, 4, 109],
  [2194115422, 5, -97],
  [2242935727, 6, -114],
  [2243755345, 5, 93],
  [2263769532, 6, 13],
  [2333469284, 7, -30],
  [2350260765, 6, 95],
  [2356133404, 7, -72],
  [2427821112, 8, -36],
  [2498641505, 9, 3],
  [2509473181, 8, 7],
  [2522197054, 9, 31],
  [2592426741, 10, 34],
  [2662382380, 11, -18],
  [2671918157, 10, 61],
  [2685443645, 11, -30],
  [2753836019, 0, -21],
  [2821285152, 1, -12],
  [2888263010, 2, -55],
  [2907039340, 1, 372],
  [2908905006, 2, -320],
  [2955162475, 3, -33],
  [2969473445, 2, 118],
  [2977548593, 3, -76],
  [3022612458, 4, -39],
  [3032438035, 3, 64],
  [3045361645, 4, -61],
  [3113518058, 5, -37],
  [3182321152, 6, 13],
  [3253526990, 7, 92],
  [3258156286, 6, -84],
  [3275987567, 7, 26],
  [3346399707, 8, 47],
  [3361631736, 7, -77],
  [3369661309, 8, 68],
  [3440951152, 9, 17],
  [3511634088, 10, 42],
  [3521420285, 9, -5],
  [3534953322, 10, 4],
  [3604339677, 11, 23],
  [3672830890, 0, 4],
  [3687728768, 11, -11],
  [3695511995, 0, 4],
  [3740952049, 1, -65],
  [3750025450, 0, 74],
  [3763538371, 1, -61],
  [3809461485, 2, -140],
  [3812595408, 1, 150],
  [3830546084, 2, -17],
  [3897375146, 3, -36],
  [3964499408, 4, 5],
  [4032326328, 5, -48],
  [4049876555, 4, 110],
  [4054055556, 5, -123],
  [4101923935, 6, -24],
  [4108949661, 5, -9],
  [4124777885, 6, 16],
  [4194543073, 7, 20],
  [4288939220, 8, 11],
  [4359552255, 9, -36],
  [4372955755, 8, 62],
  [4383073704, 9, -40],
  [4453560785, 10, -33],
];
const end = Date.UTC(2113, 0, 1);
const maxReturnGap = 400 * 86400000;

function signAt(at) {
  if (!Number.isFinite(at) || at < entries[0][0] * 1000 || at >= end) return null;
  let low = 0, high = entries.length;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (entries[mid][0] * 1000 <= at) low = mid; else high = mid;
  }
  return entries[low][1];
}

function periodsFor(natalSign, at, houses) {
  if (!Number.isInteger(natalSign) || natalSign < 0 || natalSign > 11 ||
      !Array.isArray(houses) || !houses.length ||
      !houses.every(h => Number.isInteger(h) && h >= 1 && h <= 12)) return [];
  const included = sign => houses.includes((sign - natalSign + 12) % 12 + 1);
  const currentSign = signAt(at);
  if (currentSign === null || !included(currentSign)) return [];

  // Join consecutive signs of the same phase, but preserve the gap made by
  // a retrograde departure. Report only intervals with both boundaries known.
  const periods = [];
  let inside = included(entries[0][1]), start = null;
  for (const [second, sign] of entries.slice(1)) {
    const next = included(sign);
    if (next === inside) continue;
    if (next) start = second * 1000;
    else periods.push({start, end: second * 1000});
    inside = next;
  }
  if (inside) periods.push({start, end: null});
  const current = periods.findIndex(p => (p.start === null || p.start <= at) && (p.end === null || at < p.end));
  if (current < 0) return [];
  let first = current, last = current;
  while (first > 0 && periods[first].start - periods[first - 1].end <= maxReturnGap) first--;
  while (last + 1 < periods.length && periods[last + 1].start - periods[last].end <= maxReturnGap) last++;
  return periods[first].start === null || periods[last].end === null ? [] : periods.slice(first, last + 1);
}

function boundaryLabel(edge, formatter, alternative) {
  const date = formatter.format(edge);
  const row = entries.find(entry => entry[0] * 1000 === edge);
  if (!row) return date;
  const comparison = formatter.format(edge + row[2] * 1000);
  return date === comparison ? date : date + ' (' + alternative + ' ' + comparison + ')';
}

const api = Object.freeze({signAt, periodsFor, boundaryLabel});
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else if (typeof document !== 'undefined') window.SkyRhythmSaturn = api;
else self.onmessage = ({data}) => self.postMessage(periodsFor(data.sign, data.at, data.houses));
})();
