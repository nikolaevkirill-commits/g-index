"""Print the Saturn sign catalogue embedded in saturnperiods.js (offline maintenance).

Usage: python "build saturn crossings.py" /path/to/de440s.bsp
Requires Swiss Ephemeris 2.10.03, Skyfield and NumPy; the web application
ships only the crossing times and their offsets against JPL DE440s.
Use apparent geocentric longitude, Lahiri sidereal zodiac, Moshier, and
the same UT-based civil-time convention as the independent audit.
"""
from datetime import datetime, timezone
import math
import sys
import numpy as np
from skyfield.api import load, load_file
from skyfield.framelib import ecliptic_frame
from skyfield.nutationlib import iau2000a_radians

import swisseph as swe


def jan1(year):
    return int(datetime(year, 1, 1, tzinfo=timezone.utc).timestamp())


def position(second):
    jd = 2440587.5 + second / 86400
    vector, flags, *warning = swe.calc_ut(jd, swe.SATURN, swe.FLG_MOSEPH | swe.FLG_SPEED | swe.FLG_SIDEREAL)
    assert not any(warning), warning
    assert flags & swe.FLG_MOSEPH
    return math.floor(vector[0] / 30), vector[3] >= 0


def boundary(left, right, field):
    initial = position(left)[field]
    while right - left > 1:
        mid = (left + right) // 2
        if position(mid)[field] == initial:
            left = mid
        else:
            right = mid
    return right


def crossings(start, end):
    prev = start
    sign, forward = position(prev)
    yield prev, sign
    while prev < end:
        current = min(prev + 86400, end)
        next_sign, next_forward = position(current)
        # Split at retrograde stations so that a brief double crossing within
        # one day cannot disappear just because the end signs are identical.
        segments = []
        if forward != next_forward:
            segments.append(boundary(prev, current, 1))
        segments.append(current)
        for stop in segments:
            end_sign = next_sign if stop == current else position(stop)[0]
            if sign != end_sign:
                edge = boundary(prev, stop, 0)
                if edge < end:
                    yield edge, end_sign
            sign = end_sign
            prev = stop
        forward = next_forward


def jpl_roots(kernel, edges):
    timescale = load.timescale(builtin=True)
    eph = load_file(kernel)
    earth, saturn = eph['earth'], eph['saturn barycenter']
    def signs(seconds):
        t = timescale.ut1_jd(2440587.5 + seconds / 86400)
        years = (t.tt - 2451545) / 365.25
        # Same Lahiri convention as lunar_core, using Skyfield's true-of-date frame.
        ayan = 23.8570923254552 + 0.0139688794*years + 3.07096226e-8*years**2
        ayan += np.rad2deg(iau2000a_radians(t)[0])
        longitude = earth.at(t).observe(saturn).apparent().frame_latlon(ecliptic_frame)[1].degrees
        return ((longitude - ayan) % 360 // 30).astype(int)
    seconds, new_sign = np.array(edges).T
    before, after = seconds[1:] - 43200, seconds[1:] + 43200
    assert (signs(before) == new_sign[:-1]).all() and (signs(after) == new_sign[1:]).all()
    while (after - before).max() > 1:
        mid = (before + after) // 2
        prior = signs(mid) == new_sign[:-1]
        before, after = np.where(prior,mid,before), np.where(prior,after,mid)
    eph.close()
    return after


if __name__ == "__main__":
    swe.set_ephe_path(None)
    swe.set_sid_mode(swe.SIDM_LAHIRI)
    edges = list(crossings(jan1(1888), jan1(2113)))
    print(f"  [{edges[0][0]}, {edges[0][1]}, 0],")
    for (at, sign), independent in zip(edges[1:], jpl_roots(sys.argv[1], edges), strict=True):
        print(f"  [{at}, {sign}, {independent-at}],")
