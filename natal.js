/* Sidereal D1. Birth inputs stay in memory and never enter the daily score. */
(function (root) {
  'use strict';
  const normalize = n => ((n % 360) + 360) % 360;
  const bodies = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
  function chart(instant, place) {
    const lunar = root.SkyRhythmLunar;
    const time = lunar.time(instant);
    const T = time.tt / 36525;
    // IERS Conventions (2010), chapter 5, fundamental argument Omega, arcseconds.
    // Omega is referred to the mean equinox of date. Remove mean Lahiri ayanamsha.
    const omega = (450160.398036 + T * (-6962890.5431 + T * (7.4722 + T * (0.007702 - 0.00005939 * T)))) / 3600;
    const meanNode = normalize(omega - (lunar.ayanamshaAt(time) - root.Astronomy.e_tilt(time).dpsi / 3600));
    const asc = place ? root.PersonalDaylineElection.ascendant(instant, place) : null;
    const points = bodies.map(body => [body, lunar.bodyLongitude(instant, body)]);
    points.push(['Rahu', meanNode], ['Ketu', normalize(meanNode + 180)]);
    if (asc?.status === 'computed') points.unshift(['Asc', asc.longitude]);
    return points.map(([body, longitude]) => {
      const sign = Math.floor(longitude / 30);
      return {body, longitude, sign, degree: longitude - sign * 30,
        nakshatra: Math.floor(longitude * 27 / 360),
        pada: Math.floor(longitude * 108 / 360) % 4 + 1,
        house: asc?.status === 'computed' ? (sign - asc.rashi + 12) % 12 + 1 : null};
    });
  }
  function possibleMoonSigns(date, zone) {
    const limits = zone ? [{zone}] : [{offsetHours: 14}, {offsetHours: 0}, {offsetHours: -12}];
    const signs = new Set();
    for (const limit of limits) {
      const evidence = root.PersonalDayline.birthEvidence({date, mode: 'unknown', ...limit});
      if (!evidence.rashiCandidates?.length) throw new Error('invalid birth date or time zone');
      for (const sign of evidence.rashiCandidates) signs.add(sign);
    }
    return [...signs];
  }
  root.SkyRhythmBirthChart = Object.freeze({chart, possibleMoonSigns});
})(globalThis);
