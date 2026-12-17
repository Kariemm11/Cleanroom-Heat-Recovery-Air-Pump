// Host unit tests for the controller (no hardware). Build and run:
//   g++ -std=c++17 -O1 -Wall -Iinclude test/test_control.cpp src/control.cpp -o /tmp/test_control && /tmp/test_control
// A small first-order plant closes the loops, so the tests check the real control code end to end.
#include <math.h>
#include <stdio.h>
#include <string.h>

#include "config.h"
#include "control.h"

static int fails = 0, checks = 0;
#define CHECK(cond, ...)                                  \
  do {                                                    \
    checks++;                                             \
    if (!(cond)) { fails++; printf("FAIL: "); printf(__VA_ARGS__); printf("\n"); } \
  } while (0)

// a crude rig plant, enough to close every loop
struct Plant {
  float Qsup = 0, Qfa = 0, Qex = 0, Troom = 22, Toa = -2, RHoa = 80, wroom = 0.0075f, Tph = 22, Tcc = 22, Trh = 22;
  bool flowSensorStuck = false;
  bool impellerLoose = false;                            // FAN-102's impeller slips on its shaft: the motor (tach) turns, no air moves
  float px = 6;                                          // exhaust particles after the BIBO exhaust terminals, /m³
  float pxSup = 320;                                     // supply air after the AHU H13 HEPA (PT-103), /m³
  float fanK = 2.2f;                                     // FAN-102 heat between the coils and TT-105, K (≈2 K clean filters)
  void step(const rig::Outputs& u, rig::Measured& m, float dt, bool winter) {
    auto lag = [dt](float x, float t, float tau) { return x + (t - x) * (1 - expf(-dt / tau)); };
    Qsup = lag(Qsup, impellerLoose ? 0 : 18 * u.sf, 1.2f); Qfa = lag(Qfa, 12 * u.fa, 1.2f); Qex = lag(Qex, 12 * u.ef, 1.2f);
    float imb = Qsup - Qex, dp = (imb > 0 ? 1 : -1) * powf(imb / 0.13f, 2);   // 100 % fresh air: supply in, exhaust out
    dp = rig::clampf(dp, -150, 150);
    float T1 = u.dv < 0.5f ? Toa + 0.6f * (Troom - Toa) : Toa;           // Cu plate core, ε ≈ 0.6, only with exhaust air on it
    float Cs = fmaxf(rig::capRate(Qsup), 1e-3f);
    Tph = lag(Tph, T1 + (winter ? 45 * u.cmp : 0) / Cs, 3);
    Tcc = lag(Tcc, Tph - (winter ? 0 : 90 * u.cmp) / Cs, 3);
    Trh = lag(Trh, Tcc + 30 * u.rh / Cs + fanK, 3);                       // PTC, then FAN-102's heat before TT-105
    Troom += dt * (Cs * (Trh - Troom) + 3 + 3 * (24 - Troom)) / 3000;
    // the supply carries the outdoor moisture, less what the cooling coil condenses (≈95 % RH off it)
    float wsup = fminf(rig::wFromRH(Toa, RHoa), rig::wFromRH(rig::clampf(Tcc, -30, 50), 95));
    wroom += dt * (Qsup * 1.2f / 3600 * (wsup - wroom) + 1.0f / 1000 / 3600) / 0.35f;
    const float n = powf(Qsup / 6, 1.6f);                                 // filter and duct ΔP ∝ Q^1.6, clean values at 6 m³/h
    m.FT102 = flowSensorStuck ? 0.2f : Qsup; m.FT101 = Qfa; m.PDT101 = dp; m.PDT102 = 140 * n + 5;
    m.PDT103 = 40 * n; m.PDT104 = 40 * n; m.PDT105 = 80 * n; m.PDT106 = 496 * n; m.PDT107 = 146 * n;
    m.TT101 = Toa; m.MT101 = RHoa; m.TT109 = T1; m.TT103 = Tph; m.TT104 = Tcc; m.TT105 = Trh; m.MT105 = rig::rhFromW(Trh, wsup);
    m.TT106 = Troom; m.MT106 = rig::rhFromW(Troom, wroom); m.TT107 = Troom; m.TT108 = 2;
    m.VT101 = 24; m.CT101 = u.cmp * 0.5f; m.CT102 = 0.05f + u.sf * 0.3f + u.fa * 0.5f + u.ef * 0.2f; m.CT103 = u.rh * 1.25f;
    m.PT101 = 120000; m.PT101R5 = 2400; m.PT101A = 1600; m.PT101A5 = 7; m.PT102 = px; m.PT103 = pxSup;
    m.rpm101 = u.fa * 4000; m.rpm102 = u.sf * 4000; m.rpm103 = u.ef * 4000;
  }
};

static void runFor(rig::Controller& c, Plant& p, rig::Measured& m, float seconds, bool winter) {
  for (float t = 0; t < seconds; t += 0.1f) { p.step(c.u, m, 0.1f, winter); c.step(m, 0.1f); }
}
// as runFor, with `force` overriding measurements after each plant step (a reading pushed past a limit, a sensor missing)
template <class F> static void runForced(rig::Controller& c, Plant& p, rig::Measured& m, float seconds, bool winter, F force) {
  for (float t = 0; t < seconds; t += 0.1f) { p.step(c.u, m, 0.1f, winter); force(m); c.step(m, 0.1f); }
}

int main() {
  // --- psychrometrics against reference values
  CHECK(fabsf(rig::psat(20) - 2337) < 15, "psat(20 °C) = %.0f Pa, expected ≈2339", rig::psat(20));
  float w = rig::wFromRH(22, 45);
  CHECK(fabsf(w * 1000 - 7.47f) < 0.15f, "w(22 °C, 45 %%) = %.2f g/kg, expected ≈7.5", w * 1000);
  CHECK(fabsf(rig::rhFromW(22, w) - 45) < 0.01f, "RH round trip");
  CHECK(fabsf(rig::dewPoint(w) - 9.5f) < 0.3f, "dew point = %.2f °C, expected ≈9.5", rig::dewPoint(w));
  CHECK(!strcmp(rig::gradeOf(1600, 7), "A") && !strcmp(rig::gradeOf(122000, 2400), "B") && !strcmp(rig::gradeOf(5e5f, 4000), "C"), "grades");

  // --- winter: all loops settle. FAN-102 warms the air 2.2 K after the coils: the learnt fan heat aims the coil lower,
  //     so TT-105 still holds its set point. Nothing adds moisture: the room RH floats, L6 holds 0, no A04; A18 never fires.
  {
    rig::Controller c; Plant p; rig::Measured m;
    c.sp.roomCtl = false;                          // fixed supply set point: checks L5 itself
    bool sawA18 = false;
    for (float t = 0; t < 900; t += 0.1f) { p.step(c.u, m, 0.1f, true); c.step(m, 0.1f); sawA18 |= c.alarm[rig::A18]; }
    CHECK(fabsf(m.FT102 - 6) < 0.15f, "L1 supply flow %.2f m3/h, expected 6", m.FT102);
    CHECK(fabsf(m.PDT101 - 15) < 1.5f, "L7 room pressure %.1f Pa, expected 15", m.PDT101);
    CHECK(fabsf(m.TT105 - 22) < 0.6f, "L5 supply temp %.2f, expected 22", m.TT105);
    CHECK(fabsf(c.fh - p.fanK) < 0.4f && c.k.coilSP < c.sp.winter.sup - 1.5f && fabsf(m.TT105 - c.sp.winter.sup) < 1.0f,
          "fan heat learnt %.2f K (plant %.1f K): coil SP %.2f C, supply %.2f C within 1 K of %.1f C", c.fh, p.fanK, c.k.coilSP, m.TT105, c.sp.winter.sup);
    CHECK(c.u.dv < 0.01f && !c.diverted, "L3: clean exhaust goes to the air pump (dv %.2f)", c.u.dv);
    CHECK(fabsf(m.FT101 - m.FT102) < 0.2f, "L2: fresh-air header balanced (FT-101 %.2f, FT-102 %.2f)", m.FT101, m.FT102);
    CHECK(c.activeAlarms() == 0, "no alarms at steady state (%d active)", c.activeAlarms());
    CHECK(c.L[5].out == 0 && c.L[5].i == 0, "winter: L6 holds 0 (out %.3f, integrator %.3f)", c.L[5].out, c.L[5].i);
    const float rh22 = rig::rhFromW(22, rig::wFromRH(m.TT106, m.MT106));   // the room's moisture at the spec's 22 °C
    CHECK(rh22 > 16 && rh22 < 20 && !c.alarm[rig::A04], "winter: the room RH floats (%.1f %% at %.1f C = %.1f %% at 22 C, spec about 16-20 %%), no A04",
          m.MT106, m.TT106, rh22);
    CHECK(!sawA18, "A18 never raised in normal operation, start-up included");
    CHECK(c.k.Pbase >= c.k.P * 0.5f && c.k.P > 0, "power %.1f W, baseline twin %.1f W", c.k.P, c.k.Pbase);
    CHECK(fabsf(c.k.ach - 6 / 0.0953f) < 2, "ACH %.1f", c.k.ach);
    printf("winter: Q %.2f, dP %.1f, Tsup %.2f, T off core %.2f, fan heat %.2f K, coil SP %.2f, dv %.2f, cmp %.2f, rh %.2f, room RH %.1f %%, P %.1f W, Pb %.1f W\n",
           m.FT102, m.PDT101, m.TT105, m.TT109, c.fh, c.k.coilSP, c.u.dv, c.u.cmp, c.u.rh, m.MT106, c.k.P, c.k.Pbase);
  }

  // --- loaded filters: ≈6 K of fan heat; the coil aims that much lower, so TT-105 still holds its set point (no A07)
  {
    rig::Controller c; Plant p; rig::Measured m;
    c.sp.roomCtl = false; p.fanK = 6;
    runFor(c, p, m, 1200, true);
    CHECK(fabsf(c.fh - 6) < 0.5f && fabsf(m.TT105 - c.sp.winter.sup) < 1.0f && !c.alarm[rig::A07],
          "6 K fan heat: learnt %.2f K, coil SP %.2f C, supply %.2f C (A07 %d)", c.fh, c.k.coilSP, m.TT105, c.alarm[rig::A07]);
  }

  // --- contaminated exhaust: PT-102 high → DV-101 to the bypass within 5 s + stroke, A06, the
  //     compressor stops in winter; back to the air pump only after 60 s clean
  {
    rig::Controller c; Plant p; rig::Measured m;
    runFor(c, p, m, 600, true);
    p.px = 5000;
    runFor(c, p, m, 20, true);
    CHECK(c.diverted && c.u.dv > 0.99f, "DV-101 on the bypass (dv %.2f)", c.u.dv);
    CHECK(c.alarm[rig::A06], "A06 contaminated exhaust raised");
    runFor(c, p, m, 30, true);
    CHECK(c.u.cmp == 0, "winter: compressor off while the exhaust bypasses the air pump (cmp %.2f)", c.u.cmp);
    p.px = 6;
    runFor(c, p, m, 40, true);
    CHECK(c.diverted, "still on the bypass after 40 s clean (needs 60 s)");
    runFor(c, p, m, 40, true);
    CHECK(!c.diverted && c.u.dv < 0.01f, "back to the air pump after 60 s clean (dv %.2f)", c.u.dv);
    p.px = NAN;
    runFor(c, p, m, 20, true);
    CHECK(c.diverted, "a missing PT-102 reading diverts (fail-safe)");
    c.on = false; runFor(c, p, m, 1, true);
    CHECK(c.u.dv > 0.99f, "RUN off: DV-101 de-energised, rests on the bypass");
  }

  // --- no airflow proven: compressor and PTC stay off; alarm A01 after 20 s
  {
    rig::Controller c; Plant p; rig::Measured m; p.flowSensorStuck = true;
    runFor(c, p, m, 60, true);
    CHECK(c.u.cmp == 0 && c.u.rh == 0, "heat sources locked out without airflow (cmp %.2f rh %.2f)", c.u.cmp, c.u.rh);
    CHECK(c.alarm[rig::A01], "A01 low airflow raised");
  }

  // --- sensor fault: A13 and the PTC loop holds
  {
    rig::Controller c; Plant p; rig::Measured m;
    runFor(c, p, m, 300, true);
    float hold = c.L[4].out;
    for (float t = 0; t < 10; t += 0.1f) { p.step(c.u, m, 0.1f, true); m.TT105 = NAN; c.step(m, 0.1f); }
    CHECK(c.alarm[rig::A13], "A13 sensor fault raised");
    CHECK(fabsf(c.L[4].out - hold) < 1e-6f, "L5 output held on a missing TT-105");
  }

  // --- the new monitoring sensors are not control inputs: all of them missing → no A13, no alarm, the loops carry on
  {
    rig::Controller c; Plant p; rig::Measured m;
    c.sp.roomCtl = false;
    runForced(c, p, m, 900, true, [](rig::Measured& x) { x.PDT103 = x.PDT104 = x.PDT105 = x.PDT106 = x.PDT107 = x.PT103 = NAN; });
    CHECK(c.activeAlarms() == 0 && fabsf(m.FT102 - 6) < 0.15f && fabsf(m.TT105 - 22) < 0.6f,
          "PDT-103…107 and PT-103 missing: %d alarms (none expected), Q %.2f, Tsup %.2f", c.activeAlarms(), m.FT102, m.TT105);
  }

  // --- L8 room cascade: the room settles at its set point (winter), and a fixed supply set point still works
  {
    rig::Controller c; Plant p; rig::Measured m;
    c.sp.winter.room = 22.5f;
    runFor(c, p, m, 3600, true);
    CHECK(fabsf(m.TT106 - 22.5f) < 0.3f, "L8: winter room %.2f C at its 22.5 C set point (supply SP %.2f)", m.TT106, c.k.supSP);
    c.sp.roomCtl = false;
    runFor(c, p, m, 1800, true);
    CHECK(fabsf(c.k.supSP - c.sp.winter.sup) < 0.01f && fabsf(m.TT105 - c.sp.winter.sup) < 1.0f, "fixed supply mode: supply %.2f C at %.1f C", m.TT105, c.sp.winter.sup);
  }

  // --- season change is sequenced: compressor stops, valve waits 30 s, then switches
  {
    rig::Controller c; Plant p; rig::Measured m;
    c.sp.roomCtl = false;
    runFor(c, p, m, 600, true);
    c.setSeason(rig::Season::Summer);
    p.Toa = 35; p.RHoa = 40;
    bool sawStoppedBeforeSwitch = false;
    for (float t = 0; t < 120; t += 0.1f) {
      p.step(c.u, m, 0.1f, c.season == rig::Season::Winter);
      c.step(m, 0.1f);
      if (c.season == rig::Season::Winter && c.u.cmp == 0) sawStoppedBeforeSwitch = true;
      if (c.season == rig::Season::Summer) break;
    }
    CHECK(c.season == rig::Season::Summer, "season switched to summer");
    CHECK(sawStoppedBeforeSwitch, "compressor stopped before the 4-way valve switched");
    CHECK(c.u.rvCooling, "4-way valve energised for cooling");
    CHECK(c.L[5].out == 0 && c.L[5].i == 0, "L6 enters summer from 0 (bumpless: no coil reset at the switch)");
    runFor(c, p, m, 900, false);
    CHECK(fabsf(m.TT105 - 16) < 1.0f, "summer supply temp %.2f, expected 16", m.TT105);
    printf("summer: Q %.2f, Tcc %.2f, Tsup %.2f, cmp %.2f, rh %.2f, P %.1f W, Pb %.1f W, saving %.0f %%\n",
           m.FT102, m.TT104, m.TT105, c.u.cmp, c.u.rh, c.k.P, c.k.Pbase, c.k.saving * 100);
    CHECK(m.TT109 < m.TT101 - 5, "summer: the exhaust pre-cools the fresh air through the Cu core (%.1f -> %.1f C)", m.TT101, m.TT109);
    // summer L6: humid outdoor air (35 °C / 40 %) → the coil set point is reset down until the room RH is at its limit
    runFor(c, p, m, 2700, false);
    CHECK(c.L[5].out > 0.05f && c.k.coilSP < c.sp.summer.coil - 0.5f && fabsf(m.MT106 - c.sp.rh) < 2.0f && !c.alarm[rig::A04],
          "summer: L6 %.2f resets the coil SP to %.2f C, room RH %.1f %% held at its %.0f %% limit (A04 %d)", c.L[5].out, c.k.coilSP, m.MT106, c.sp.rh, c.alarm[rig::A04]);
    printf("summer L6: coil SP %.2f, Tcc %.2f, room RH %.1f %%, supply RH %.1f %%, rh %.2f\n", c.k.coilSP, m.TT104, m.MT106, m.MT105, c.u.rh);
    p.px = 5000;                                   // contaminated exhaust in summer: diverted, and the compressor
    runFor(c, p, m, 40, false);                    // must stop too (no exhaust air on its condenser coil)
    CHECK(c.diverted && c.u.cmp == 0, "summer: compressor off while diverted (dv %.2f, cmp %.2f)", c.u.dv, c.u.cmp);
  }

  // --- compressor protection while it cycles at minimum speed (a mild winter day, 10 °C: with FAN-102's heat the
  //     duty is below the minimum; at 14 °C the air off the Cu core already meets the lowered coil set point)
  {
    rig::Controller c; Plant p; rig::Measured m; p.Toa = 10; c.sp.roomCtl = false;
    float lastChange = -1, minOff = 1e9f, minOn = 1e9f; bool was = false; int changes = 0;
    for (float t = 0; t < 7200; t += 0.1f) {
      p.step(c.u, m, 0.1f, true); c.step(m, 0.1f);
      bool is = c.u.cmp > 0;
      if (is != was) {
        if (lastChange >= 0) { if (was) minOn = fminf(minOn, t - lastChange); else minOff = fminf(minOff, t - lastChange); }
        lastChange = t; was = is; changes++;
      }
    }
    printf("compressor (winter): %d on/off changes in 2 h, shortest off %.0f s, shortest on %.0f s\n", changes, minOff, minOn);
    CHECK(changes >= 4, "compressor cycles at minimum speed (%d changes)", changes);
    CHECK(minOff >= 175, "shortest compressor off-time %.0f s (min 180 s, less the slew to zero)", minOff);
    CHECK(minOn >= 115, "shortest compressor run %.0f s (min 120 s)", minOn);
  }

  // --- manual mode is bumpless
  {
    rig::Controller c; Plant p; rig::Measured m;
    runFor(c, p, m, 300, true);
    c.L[0].mv = c.L[0].out; c.L[0].man = true;
    runFor(c, p, m, 5, true);
    c.L[0].man = false;
    float before = c.L[0].out;
    runFor(c, p, m, 0.2f, true);
    CHECK(fabsf(c.L[0].out - before) < 0.02f, "bumpless return to auto (%.3f → %.3f)", before, c.L[0].out);
  }

  // --- energy integrates
  {
    rig::Controller c; Plant p; rig::Measured m;
    runFor(c, p, m, 3600, true);
    CHECK(c.Ewh > 1 && c.EwhBase > c.Ewh * 0.5, "energy %.2f Wh, baseline %.2f Wh", c.Ewh, c.EwhBase);
    CHECK(fabs(c.co2g - c.Ewh * 0.5) < 1e-3, "CO2 = E x EF");
  }

  // --- A04 is high only: a humid room raises it after 120 s; in winter L6 still holds 0 (nothing to drive)
  {
    rig::Controller c; Plant p; rig::Measured m;
    runFor(c, p, m, 300, true);
    auto humid = [](rig::Measured& x) { x.MT106 = 57; };             // 12 points above the 45 % limit
    runForced(c, p, m, 115, true, humid);
    bool early = c.alarm[rig::A04];
    runForced(c, p, m, 10, true, humid);
    CHECK(!early && c.alarm[rig::A04] && c.L[5].out == 0, "A04 raised after 120 s with the room RH 12 points above its limit (L6 in winter %.2f)", c.L[5].out);
    runFor(c, p, m, 1, true);
    CHECK(!c.alarm[rig::A04], "A04 clears with the room back below its limit (RH %.1f %%)", m.MT106);
  }

  // --- AHU filter ΔP: each transmitter above its filter's final ΔP raises its own alarm after 10 s, and no other
  {
    rig::Controller c; Plant p; rig::Measured m;
    runFor(c, p, m, 300, true);
    const struct { float rig::Measured::*pv; float fin; rig::AlarmId id; const char* tag; } F[] = {
        {&rig::Measured::PDT103, 150, rig::A15, "PDT-103"}, {&rig::Measured::PDT104, 150, rig::A16, "PDT-104"},
        {&rig::Measured::PDT105, 250, rig::A17, "PDT-105"}, {&rig::Measured::PDT102, 450, rig::A09, "PDT-102"}};
    for (const auto& f : F) {
      runForced(c, p, m, 30, true, [&f](rig::Measured& x) { x.*f.pv = f.fin - 1; });   // at the final ΔP: not yet
      bool atFinal = c.alarm[f.id];
      runForced(c, p, m, 9, true, [&f](rig::Measured& x) { x.*f.pv = f.fin + 20; });
      bool early = c.alarm[f.id];
      runForced(c, p, m, 2, true, [&f](rig::Measured& x) { x.*f.pv = f.fin + 20; });
      int filterAlarms = c.alarm[rig::A09] + c.alarm[rig::A15] + c.alarm[rig::A16] + c.alarm[rig::A17];
      CHECK(!atFinal && !early && c.alarm[f.id] && filterAlarms == 1, "%s at %.0f Pa (final %.0f Pa) raises %s after 10 s, and only it (%d filter alarms)",
            f.tag, f.fin + 20, f.fin, rig::ALARMS[f.id].id, filterAlarms);
      runFor(c, p, m, 1, true);
      CHECK(!c.alarm[f.id], "%s clears with %s back at its clean value (%.0f Pa)", rig::ALARMS[f.id].id, f.tag, m.*f.pv);
    }
  }

  // --- A18 supply-fan proving: the impeller lets go, the motor still turns (tach fine, no A14) but PDT-106 collapses
  {
    rig::Controller c; Plant p; rig::Measured m;
    runFor(c, p, m, 300, true);
    p.impellerLoose = true;
    runFor(c, p, m, 18, true);
    bool early = c.alarm[rig::A18];
    runFor(c, p, m, 7, true);
    CHECK(!early && c.alarm[rig::A18] && !c.alarm[rig::A14], "A18 raised 20 s after the impeller lets go (PDT-106 %.0f Pa, FAN-102 %.0f %%, tach %.0f rpm, A14 %d)",
          m.PDT106, c.u.sf * 100, m.rpm102, c.alarm[rig::A14]);
  }
  // … its threshold follows the flow set point, 0.3 · 496 · (Q_SP / 6)^1.6, and it needs FAN-102 at ≥ 15 %
  {
    rig::Controller c; Plant p; rig::Measured m;
    c.sp.flow = 4.5f;
    runFor(c, p, m, 300, true);
    const float thr = 0.3f * 496 * powf(c.sp.flow / 6, 1.6f);
    bool normal = c.alarm[rig::A18];
    runForced(c, p, m, 25, true, [thr](rig::Measured& x) { x.PDT106 = 1.1f * thr; });
    bool above = c.alarm[rig::A18];
    runForced(c, p, m, 25, true, [thr](rig::Measured& x) { x.PDT106 = 0.9f * thr; });
    CHECK(!normal && !above && c.alarm[rig::A18], "A18 threshold %.0f Pa at %.1f m3/h: off at 110 %%, on at 90 %%", thr, c.sp.flow);
    c.sp.flow = 2.0f;                              // FAN-102 ≈ 11 %: below the 15 % proving minimum
    runFor(c, p, m, 120, true);
    runForced(c, p, m, 25, true, [](rig::Measured& x) { x.PDT106 = 0; });
    CHECK(c.u.sf < 0.15f && !c.alarm[rig::A18], "A18 needs FAN-102 at >= 15 %% (command %.0f %%, PDT-106 forced to 0)", c.u.sf * 100);
  }

  // --- A19: supply air after the AHU HEPA above 3 520 /m³ (H13 leak or bypass) for 30 s; like A10…A12 it does not need RUN
  {
    rig::Controller c; Plant p; rig::Measured m;
    runFor(c, p, m, 300, true);
    bool normal = c.alarm[rig::A19];
    p.pxSup = 30000;                               // 0.5 % H13 penetration
    runFor(c, p, m, 28, true);
    bool early = c.alarm[rig::A19];
    runFor(c, p, m, 4, true);
    CHECK(!normal && !early && c.alarm[rig::A19], "A19 raised 30 s after PT-103 reads %.0f /m3 (320 normal)", m.PT103);
    c.on = false; runFor(c, p, m, 5, true);
    CHECK(c.alarm[rig::A19], "A19 stays raised with RUN off");
  }

  // --- alarm table: ids in order; A04, A09 and the new A15…A19 with the spec's delays and severities
  {
    bool ids = rig::ALARM_COUNT == 19;
    char id[8];
    for (int i = 0; i < rig::ALARM_COUNT; i++) { snprintf(id, sizeof id, "A%02d", i + 1); ids &= !strcmp(rig::ALARMS[i].id, id); }
    CHECK(ids, "alarm ids A01-A19 in table order (%d alarms)", (int)rig::ALARM_COUNT);
    const struct { rig::AlarmId id; float delay; bool serious; } S[] = {{rig::A04, 120, false}, {rig::A09, 10, false}, {rig::A15, 10, false},
                                                                       {rig::A16, 10, false}, {rig::A17, 10, false}, {rig::A18, 20, true}, {rig::A19, 30, true}};
    bool spec = true;
    for (const auto& s : S) spec &= rig::ALARMS[s.id].delay == s.delay && rig::ALARMS[s.id].serious == s.serious;
    CHECK(spec, "A04, A09, A15-A19 delays and severities as in the spec");
  }

  // --- I²C muxes: channel 0…7 → mux 1 (0x70), 8…15 → mux 2 (0x71), one bit per channel, the other mux closed first;
  //     the spec's channels; the DLHR-L10D pressure conversion at its end points
  {
    bool all = true;
    for (int ch = 0; ch < cfg::MUX_CHANNELS; ch++)
      all &= cfg::muxAddr(ch) == (ch < 8 ? 0x70 : 0x71) && cfg::muxOther(ch) == (ch < 8 ? 0x71 : 0x70) && cfg::muxBit(ch) == (1 << (ch % 8));
    CHECK(all, "muxAddr / muxOther / muxBit for channels 0-15");
    const uint8_t hub[] = {cfg::MUX_SDP_PRE, cfg::MUX_SDP_PANEL, cfg::MUX_SDP_BAG, cfg::MUX_DLHR_FAN, cfg::MUX_SDP_DUCT, cfg::MUX_SPS_SUPPLY};
    bool spec = cfg::muxAddr(cfg::MUX_SDP_HEPA) == 0x70 && cfg::muxBit(cfg::MUX_SDP_HEPA) == 0x08;
    for (int i = 0; i < 6; i++) spec &= cfg::muxAddr(hub[i]) == 0x71 && cfg::muxBit(hub[i]) == (1 << i);
    CHECK(spec, "PDT-103, -104, -105, -106, -107 and PT-103 on mux 2 ch0-ch5; PDT-102 on mux 1 ch3");
    CHECK(fabsf(cfg::dlhrPa(0x800000)) < 1e-3f && fabsf(cfg::dlhrPa(15099494) - 2490.889f) < 0.1f && fabsf(cfg::dlhrPa(1677722) + 2490.889f) < 0.1f,
          "DLHR-L10D: 0.5 / 0.9 / 0.1 x 2^24 -> %.1f / %.1f / %.1f Pa (0, +-10 inH2O)", cfg::dlhrPa(0x800000), cfg::dlhrPa(15099494), cfg::dlhrPa(1677722));
  }
  // SPS30 correction factors from the ISO 21501-4 classification counts: both size channels scaled, NaN kept
  {
    rig::Setpoints sp; sp.kPT101 = 1.5f; sp.kPT101A = 0.8f;
    rig::Measured q; q.PT101 = 1000; q.PT101R5 = 10; q.PT101A = 2000; q.PT101A5 = NAN;
    rig::correctParticles(q, sp);
    CHECK(fabsf(q.PT101 - 1500) < 0.01f && fabsf(q.PT101R5 - 15) < 0.01f && fabsf(q.PT101A - 1600) < 0.01f && isnan(q.PT101A5),
          "SPS30 correction: PT-101 x1.5 -> %.0f / %.0f, PT-101A x0.8 -> %.0f, NaN kept", q.PT101, q.PT101R5, q.PT101A);
  }

  printf("%d checks, %d failed\n", checks, fails);
  return fails ? 1 : 0;
}
