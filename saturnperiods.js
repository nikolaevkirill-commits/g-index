'use strict';
// The birth chart and daily score are not needed here. Input is a sign and a viewing instant.
function saturnPeriods(longitude, natalSign, at, houses) {
  const day = 86400000, hour = 3600000, span = 12 * 365.25 * day;
  const included = lon => houses.includes(((Math.floor(lon / 30) - natalSign) % 12 + 12) % 12 + 1);
  if (!Number.isFinite(at) || !Number.isInteger(natalSign) || natalSign < 0 || natalSign > 11 ||
      !Array.isArray(houses) || !houses.length || !houses.every(h=>Number.isInteger(h)&&h>=1&&h<=12) ||
      !included(longitude(at))) return [];
  function crossings(direction) {
    const found = [];
    let time = at, lon = longitude(at), lastFlip = at;
    while (Math.abs(time - at) < span) {
      const degree = ((lon % 30) + 30) % 30;
      const step = Math.min(degree, 30-degree) < 0.75 ? hour : 3 * day;
      const next = time + direction * step, nextLon = longitude(next);
      if (included(lon) !== included(nextLon)) {
        let left = Math.min(time,next), right = Math.max(time,next);
        const initial = included(longitude(left));
        while (right - left > 60000) {
          const mid = (left + right) / 2;
          if (included(longitude(mid)) === initial) left = mid; else right = mid;
        }
        found.push(right); lastFlip = right;
      } else if (!included(nextLon) && Math.abs(next-lastFlip) > 400*day) {
        break;
      }
      time = next; lon = nextLon;
    }
    return found;
  }
  const before = crossings(-1), after = crossings(1);
  if (before.length % 2 === 0 || after.length % 2 === 0) return [];
  const edges = before.reverse().concat(after), periods = [];
  for (let i = 0; i < edges.length; i += 2) periods.push({start:edges[i],end:edges[i+1]});
  return periods;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = saturnPeriods;
} else {
  importScripts('./astronomy-engine-2.1.19.min.js', './lunar_core_v1.js?v=fp572-lunar-display');
  self.onmessage = ({data}) => {
    const intervals = saturnPeriods(t => self.SkyRhythmLunar.bodyLongitude(t,'Saturn'),data.sign,data.at,data.houses);
    self.postMessage(intervals);
  };
}
