# Build and commissioning guide

These are the steps to turn the CAD, the wiring and the firmware into a working rig, and then prove it works. Read the *Fit check* (calculations §17) first: the AHU and the air pump keep Model C's shape, so the compressor, receiver, accumulator and blowers mount on the plant-room floor beside them.

## 1. Mechanical build

1. **Enclosure.** Cut the 5 mm cast acrylic panels from `cad/drawings/enclosure-GA.pdf` (A2, 1:6: panel views, cut-outs and the cut list), or laser-cut them straight from the 1:1 profiles in `cad/dxf/enclosure-panels/`. Bond them with acrylic cement (dichloromethane-based) on the aluminium 20×20 base frame. Fit the partition at x = 0 with the supply sleeve at the top and the two low-level exhaust-terminal openings; cut the roof opening for the common exhaust stack (front-right of the plant room, away from the fresh-air intake). Cut the 70 × 54 mm opening for exhaust terminal 3 low in the right wall, behind the operator (seen from outside: centre 255 mm from the left edge, 36.5 mm above the bottom edge), and the 19 × 13.5 mm penetration for collector C in the back wall on the plant-room side of the partition (centre 17.5 mm from the partition, 105 mm above the bottom edge). The fresh-air louvre is the only opening in the outdoor wall. Drill the three Ø12 mm classification ports in the back wall of the clean room and fit Ø12 mm bulkhead unions with red caps: **SP-101** (fill-point sample: centre 240 mm from the partition on the clean-room side, 155 mm above the bottom edge), **SP-102** (return: 80 mm from the partition, 95 mm above the bottom edge) and **SP-103** (room sample: 120 mm from the partition, 125 mm above the bottom edge).
2. **Units.** 3D-print or laser-cut the AHU and air-pump unit casings from the STEP sub-assemblies (`cad/step/AHU.step`, `cad/step/Heat-recovery_air-pump_unit.step`). The AHU is a single-deck 100 % fresh-air unit: no mixing box, no extract deck, no core. Seal the joints with silicone; every leak spoils the pressure and energy figures.
3. **Cu plate core.** Make the core from 0.3 mm copper (Cu-ETP) plates with a 2 mm gap (calculations §4: about a 66 mm cube). Polish both faces to **Ra ≤ 0.8 µm** and check with a profilometer; fold and seal the edges so the two streams cannot touch. Leak-test the core: pressurise one side to 200 Pa and check that the other side stays at 0 Pa.
4. **Ducts.** All ducts are **rectangular**: make them from 2 mm clear PETG or acrylic sheet, solvent-welded, at the sections in calculations §11 (e.g. riser 31 × 22 mm, air-pump lanes and exhaust 16 × 22 mm), with mitred elbows. Fit a slide gate in the core-bypass branch (shut in service, open only for the baseline test).
5. **Filters.** Cut the filter media to the CAD faces. Bond the H13 (AHU and the stack final filter) and H14 (terminals and LAF) media into their frames with polyurethane, then **leak-scan** every frame with a particle counter before use. Every terminal is **bag-in/bag-out**: fit the change ring and a PVC change bag to each housing, so a used filter is bagged out without being touched.
6. **Clean room.** Fit the false ceiling at 400 mm with its three BIBO ceiling terminals (terminal 1 over the room; terminals 2 + 3, 72 × 72 mm, above and just behind the operator, fed by a tee at the end of the riser), the three low-level BIBO exhaust terminals (two in the partition; the third low on the right wall behind the operator, with its housing outside the wall and collector C run outside the right and back walls into the plant room), the hinged door with an EPDM seal, the pass box (two doors with a mechanical interlock, UV lamp) and the staging bench beside it. Set the vial filling machine and the operator position along the right wall, the operator's back to the right wall (under ceiling terminals 2 + 3, in front of exhaust terminal 3), and hang the **LAF hood** over the filler with its PVC skirts down to the RABS. The hood's base plate is closed except for the **40 × 40 mm first-air nozzle** (stainless, 42 mm long, honeycomb outlet) centred over the needles; seal the plate and the nozzle to the hood so all the LAF air leaves through the nozzle. Fit the SP-101 sample probe (Ø12 mm inlet, facing up into the first air) beside the PT-101 probe at the fill point and run its tube over the RABS to SP-101; fit the short down-turned elbow inside SP-102; fit the SP-103 stainless lance from the back wall to the middle of the Grade B area with its probe facing up at working height, on its floor support.
7. **Exhaust safety.** Fit PT-102 (SPS30 with a short sample probe) and TT-107 on the exhaust main, then DV-101 (spring-return actuator, SPDT end switch wired into the J4 fan feed), FAN-103B on a shelf beside the fresh-air compressor (every exhaust has already passed an H14 terminal at the room wall), and the common roof stack with the **H13 bag-in/bag-out final filter** above the roof (after both routes join) and its rain cap on top. Run the air-pump unit's exhaust up the back-left corner and along the top of the plant room to the same stack, with a backdraft damper on each branch.
8. **Sensors.** Fit DS18B20 probes in the air stream (not touching a coil; TT-109 at the AHU inlet), the SHT31s in a shaded spot of the stream, and the D6F flow sensors on straight runs (≥ 5 D upstream, 2 D downstream). Run PDT-101's tubes to the room and to a lab reference port.
9. **AHU ΔP transmitters.** The four mechanical filter ΔP gauges on the AHU casing are replaced by transmitters: PDT-103 (pre-filter), PDT-104 (panel filter), PDT-105 (bag filter) and PDT-102 (H13 HEPA), all SDP810-500Pa, and PDT-106 (All Sensors DLHR-L10D) across FAN-102. Fit barbed taps upstream and downstream of each filter and at the fan inlet and outlet; where one point serves two transmitters (between the pre-filter and the panel filter, and between the panel and the bag filter) use one tap and a tee. Run short silicone impulse tubes with no kinks or low points, + to the upstream tap (PDT-106: + to the fan outlet, − to the fan inlet). Mount the AHU sensor-hub board (mux 2) on the casing beside them (`04-pcb-and-harness.md`).
10. **Supply-air station.** On the supply riser in the plant room, after FT-102 and just before the supply duct passes through the partition into the clean room: TT-105 / MT-105 (SHT31, moved here from the AHU) in the air stream; a riser tap to PDT-107's + port, with its − port open to the plant room; and PT-103's 316L isokinetic probe facing upstream in the riser, with a short sample tube to the SPS30. Size the probe inlet so its velocity matches the riser's (≈ 2.5 m/s at 6 m³/h, calculations §11).

## 2. Refrigerant circuit (certified technician only)

Use R32 (A2L) and work to EU F-gas Regulation 2024/573.

1. Mount the compressor, receiver (≥ 15 cm³), accumulator (≥ 20 cm³), 4-way valve, filter-drier, sight glass and EEV on the plant-room floor. Braze the copper lines (1/8" liquid, 3/16" suction) under a nitrogen purge.
2. **Pressure test** with dry nitrogen to the compressor maker's test pressure. Hold it 24 h with no drop.
3. **Evacuate** to < 500 µm Hg. After isolating the pump it must stay below 1 000 µm Hg for 10 min.
4. **Charge** through the liquid-side Schrader port **by weight**, with the cylinder on a scale. Start at 30 g, run in summer mode, then add in 2 g steps until the sight glass is clear and the superheat is 5–8 K. The design estimate is about 40 g. Record the final charge on the rig label.
5. Leak-check with an electronic A2L detector. Fit the caps on both ports.

## 3. Electrics

1. Build the main PCB and the strips (`04-pcb-and-harness.md`). Follow the power sheet (`03-wiring-power.svg`): fuses F1–F5, the CT placement and the 0 V star point.
2. Before connecting the ESP32, check that 24 V comes up through a current-limited supply, the buck gives 5.0 V, and there is no short on any J connector.
3. Fit the PTC thermal fuse (130 °C) in series. Connect PE from the PSU to the rig frame.
4. Plug the AHU sensor-hub board into J25 only after these checks pass, and check +3.3 V and +5 V at its H-IN connector before its sensors are connected.

## 4. Firmware

Flash it as in `firmware/README.md`. At first boot, check the **SCAN** printout on both muxes (the devices expected on each channel are in `04-pcb-and-harness.md`, build order step 2), paste the 1-Wire ROM codes into `config.h` and reflash. Then send `RUN off` and `ZERO` with all loads off.

## 5. Sensor calibration

| Sensor | Method | Accept |
|---|---|---|
| FT-101, FT-102 (D6F) | Fill the `D6F_V`/`D6F_MS` table from the datasheet curve. Measure each flow against a reference: a calibrated vane anemometer in a straight tube, or the bag method (time to fill a known volume). Adjust `FT10x_KP`. | ±5 % at 3 and 6 m³/h |
| PDT-101 … PDT-105, PDT-107 (SDP810) | Zero with both ports open to the same air (fans off, impulse tubes pulled off). Check against an inclined manometer, or a digital manometer on the same taps. | 0 ± 1 Pa open; ±1 Pa at 15 Pa (PDT-101); ±5 % at the clean filter ΔP |
| PDT-106 (DLHR-L10D) | Zero the same way. The firmware's conversion matches the DLHR datasheet span and offset: ΔP = 1.25 · (P_raw − 0.5 · 2²⁴) / 2²⁴ · 20 inH₂O, with 1 inH₂O = 249.09 Pa, so 0 Pa is P_raw ≈ 8 388 608 (0.5 · 2²⁴) and ±10 inH₂O is 0.9 / 0.1 · 2²⁴. Still check the command byte and the status bits against the datasheet. Apply a known ΔP (e.g. 500 Pa) to the + port and check the value and the sign. | zero within the datasheet offset; ±5 % at 500 Pa |
| TT/MT (SHT31), TT (DS18B20) | Put all the probes together in one still-air box beside a reference thermometer for 30 min. Note the offsets in `config.h` if any are > 0.3 K. | ±0.3 K, ±3 % RH |
| CT-101 … 103 (ACS712) | Zero with the loads off. Check against a clamp meter or bench supply at about 1 A. | ±20 mA |
| PT-101 … PT-103 (SPS30) | Compare with a reference counter next to it. The SPS30 is for trends and demonstrations only. PT-101 and PT-101A get correction factors from the classification counts (§8 step 5). | indicative |

## 6. Loop tuning and checks

Bring the loops in one at a time. Put the others in `MAN` at a fixed output.

1. **L1 airflow** (FAN-102): step the set point 5 → 6 m³/h. FT-102 should settle within 10 s without oscillating.
2. **L7 room pressure** (FAN-103): the room should hold +15 Pa ±2 Pa. Open the door: A02 is raised, and it should recover within 30 s after the door closes.
3. **L2 fresh-air header**: FT-101 should follow FT-102 within 0.2 m³/h. **L3 diverter**: `SET trip 10` makes the clean exhaust count as dirty: DV-101 must throw to the bypass within 5 s + its stroke, FAN-103B must start, A06 must show, and in winter the compressor must stop. `SET trip 1000` again: DV-101 returns after 60 s. Pull the J5 plug (or `RUN off`): DV-101 must spring to the bypass.
4. **L4 compressor**, **L5 PTC**, **L6 RH limit** (summer only: it lowers the cooling-coil set point while MT-106 is above the RH limit; in winter it holds 0 and the room RH floats): these are slow loops. Give each 30 min and log with the live monitor. Retune K_p/T_i only if a loop oscillates: halve K_p first.
5. **Interlocks:** stop the supply fan with `MAN L1 0`. The PTC and the compressor must drop out within 1 s.

## 7. AHU filters, supply fan and supply-air station

Do this with new (clean) filters, before the performance tests, and log it with the live monitor. The clean and final values are those of calculations §12.

1. **Zero** every ΔP transmitter with both ports open (§5), then refit the impulse tubes: + to the upstream tap, PDT-106's + to the fan outlet, PDT-107's + to the riser tap with its − port open to the plant room. Check PDT-106's DLHR-L10D conversion against its datasheet (§5).
2. **Filters at 6 m³/h.** `RUN on`, `SET flow 6.0`, and wait until FT-102 and FT-101 settle at 6.0 m³/h (the pre-filter carries FAN-101's flow). Check each filter's ΔP against its clean value:

    | Tag | Filter | Clean at 6 m³/h | Final (alarm) |
    |---|---|---|---|
    | PDT-103 | outdoor-air pre-filter (ISO Coarse 60 %) | 40 Pa | 150 Pa (A15) |
    | PDT-104 | panel filter (ISO ePM10 50 %) | 40 Pa | 150 Pa (A16) |
    | PDT-105 | bag filter (ISO ePM1 55 %) | 80 Pa | 250 Pa (A17) |
    | PDT-102 | H13 HEPA | 145 Pa | 450 Pa (A09) |

    A reading far below the clean value means air passing the filter frame or a loose tube; far above, a blocked or wrong filter or a tube on the wrong tap. Record the clean readings: they start each filter's loading record.

3. **Supply fan.** PDT-106 (FAN-102 outlet − inlet) must read ≈ 496 Pa, the clean supply-path total. A much lower value with the fan running means a fan or impeller fault, a tube off, or air leaking past the fan.
4. **Supply-air station.** Record PDT-107: ≈ 146 Pa (the terminal HEPAs, their face screens and the +15 Pa room). It rises towards ≈ 476 Pa as the terminal HEPAs load.
5. **PT-103** after the AHU HEPA must read well below 3 520 /m³ (design ≈ 320 /m³ with 2 × 10⁷ /m³ outdoors). A higher count means a leak in the H13 or past its frame: scan it (§1 step 5) before going on.
6. **Alarms A15–A19**, with `RUN on`:
    - **A15, A16, A17:** take both impulse tubes off the transmitter and apply a test pressure across its ports with a hand pump, reading a reference manometer on a tee: 160 Pa on PDT-103 (A15) and PDT-104 (A16), 260 Pa on PDT-105 (A17). The alarm (warning) must come up after 10 s and clear when the pressure is released. Refit the tubes.
    - **A18:** take both tubes off PDT-106 while FAN-102 runs. It reads 0 Pa, below 0.3 × 496 ≈ 149 Pa at 6 m³/h, so A18 (serious) must come up after 20 s. It clears when the tubes are refitted.
    - **A19:** pull PT-103's sample tube off the probe, so the SPS30 draws plant-room air (about 10⁷ /m³). A19 (serious) must come up after 30 s, and clear when the tube is refitted and the count has fallen.

## 8. Performance tests

1. **ACH.** ACH = FT-102 / 0.0953 m³. Cross-check with a tracer decay: fill the room with smoke or CO₂, then log the decay. ACH = ln(C₀/C)/t.
2. **Recovery time 100:1.** Raise the particle count with a smoke puff and time the drop to 1 % on PT-101. Expect about 4.6/ACH h, ≈ 4.4 min at 62.9 ACH.
3. **Energy A/B test** (calculations §10): with 100 % fresh air both runs have the same ventilation. Keep DV-101 on the air pump (`MAN L3 0`) in run A.
   - Run A: `REC on`, 60 min after 30 min to settle, then `RESET energy` and log 60 min.
   - Run B: open the core-bypass slide gate and close the air-pump fresh-lane gate, then send `REC off`. Settle 30 min, `RESET energy`, and log 60 min under the same outdoor conditions.
   - Saving = 1 − E_A / E_B. Compare it with the live twin's figure. The model predicts 50 % (winter design) and 34 % (summer design).
4. **Containment.** Check that the room holds Grade B in operation (PT-101 < 352 000 /m³) and the fill point Grade A under the LAF (PT-101A < 3 520 /m³) with the filler running and the operator present. Opening the pass box door should give only a short, small rise. Smoke test: smoke released at the filler must move away from the operator, towards the low-level exhausts. Release test: a puff of test dust at the filler must throw DV-101 (PT-102 above the trip level) and the exhaust must return to the air pump a few minutes later.

5. **GMP classification (ISO 14644-1, EU GMP Annex 1).** PT-101 / PT-101A (SPS30) are indicative only, so classify with a calibrated **ISO 21501-4** particle counter (valid calibration certificate; rent or borrow one). A **2.83 L/min** counter suits the rig (it draws about 3 % of the supply). A 28.3 L/min counter must return its exhaust through SP-102, or the room loses about 28 % of its supply.
   - **Before counting:** do the four pre-count tests in step 6 (HEPA leak test, room pressures, LAF speed, smoke test) and record them on the results sheet.
   - **Connect:** uncap the port for the location and SP-102. Counter inlet to SP-101 (fill point) or SP-103 (room) with a short tube (about 1 m in total, no kinks), counter exhaust to SP-102 if the counter has an exhaust port. Purge: run the counter for 1 min and discard the reading.
   - **Locations:** one per zone (floor ≈ 0.25 m², ISO 14644-1 Table A.1): the fill point through SP-101 and the room centre through SP-103. Both probes are fixed, so the door stays shut; move only the counter's inlet tube from one port to the other, then purge again.
   - **Sample volume per location:** at least 2 L and 1 min, and V = 20 / C · 1000 L. Grade A at 0.5 µm needs 5.7 L (2.0 min at 2.83 L/min). Grade B in operation needs 6.8 L for the 5 µm channel (2.4 min).
   - **States:** *at rest* (fans running at design flow, filler and operator idle, pass box shut) and *in operation* (filler running, pass box cycled, operator working).
   - **Pass:** every reading at or below its limit. Grade A: ≤ 3 520 /m³ (≥0.5 µm), at rest and in operation. Grade B: ≤ 3 520 /m³ at rest; ≤ 352 000 /m³ (≥0.5 µm) and ≤ 2 930 /m³ (≥5 µm) in operation.
   - **During each count** log PT-101 / PT-101A from the HMI (Data log). The ratio counter ÷ SPS30 is each sensor's correction factor for this rig: enter it with `SET kpt101 <factor>` (room, from the SP-103 count) and `SET kpt101a <factor>` (fill point, from the SP-101 count). It is stored in the controller, and PT-101 / PT-101A read on the counter's scale from then on.
   - **Report:** counter model, serial number and calibration certificate; a sketch of the locations; volumes, counts and pass/fail per zone and state; the LAF speed deviation. Refit the caps on all three ports afterwards.

| Zone | State | Location | Min volume | Limit ≥0.5 µm | Limit ≥5 µm | Result |
|---|---|---|---|---|---|---|
| Grade A (fill point) | at rest | SP-101 probe | 5.7 L | 3 520 /m³ | – | |
| Grade A (fill point) | in operation | SP-101 probe | 5.7 L | 3 520 /m³ | – | |
| Grade B (room) | at rest | SP-103 probe | 5.7 L | 3 520 /m³ | – | |
| Grade B (room) | in operation | SP-103 probe | 6.8 L | 352 000 /m³ | 2 930 /m³ | |

6. **Pre-count tests (ISO 14644-3), before the step 5 counts.** Do them in this order and record every reading. The simulator's HMI has a *Pre-count tests* screen that runs all four in 3D, as a rehearsal.
   - **HEPA leak test (every H14 filter, on the bench before fitting).** Once fitted, the air reaching a terminal has already passed the AHU H13, so there are too few particles upstream to find a leak. Clamp the frame on a small test box with a fan and blow smoke-laden air through it at about its normal flow (an incense stick or smoke pen is enough). Upstream concentration ≥ 10⁷ /m³ (≥0.5 µm, measured with the counter). Scan the downstream face with the counter probe 1–3 cm from the face at about 2–3 cm/s in overlapping strokes, then the frame edges and the seal. **Pass:** no reading above 0.01 % of the upstream concentration. A leak: reseal with polyurethane and retest. After fitting, a quick count at each terminal face with the rig running should read close to 0.
   - **Room pressures.** Door shut, `RUN on`, 6 m³/h, wait 10 min. Read PDT-101 on the HMI and check it once with a handheld digital manometer (0–100 Pa, ±1 Pa) on the same reference tube. **Pass:** +15 Pa ±2 Pa, steady for 5 min (record three readings). Open the door briefly: A02 must come up, and the pressure must recover when it is shut.
   - **LAF speed.** Calibrated hot-wire anemometer, Ø3 mm probe, 0.01 m/s resolution. Check FT-102 = 6.0 m³/h (the LAF gets 40 %, 2.4 m³/h). Measure 20 mm below the nozzle outlet at five points (the centre and the middle of each quarter of the 40 × 40 mm opening), 15 s average each. **Pass:** every point 0.36–0.54 m/s (design 0.42) and within ±20 % of the mean of the five. Also record the speed at needle height (about 60 mm below the outlet); if it is below 0.36 m/s there, lengthen the nozzle or raise the LAF share.
   - **Smoke test (airflow visualisation).** Water-fog generator preferred (glycol only in small puffs: it leaves residue). Film it with a timestamp against a dark background; the video is the record. At the nozzle, release fog at the outlet edge and beside the needles: it must go straight down onto the needles and away, with no swirl or back-flow into the first air (check that the gantry beam does not deflect it). In the room, release fog near the operator, at the pass-box inner door and near the room door: it must move down and towards the low-level exhausts, never towards the filler. Repeat in operation (filler running, pass box cycled). **Afterwards** let the rig run at least 15 min (more than three 100:1 recovery times) and check that PT-101 is back to its normal level before counting.

| Pre-count test | Equipment | Pass | Result |
|---|---|---|---|
| HEPA leak (each H14) | ISO 21501-4 counter, test box + fan, smoke source | ≤ 0.01 % of upstream at every point | |
| Room pressure | PDT-101 + digital manometer 0–100 Pa | +15 ±2 Pa, steady 5 min; A02 on door open | |
| LAF speed (5 points, 20 mm below outlet) | hot-wire anemometer, Ø3 mm probe | 0.36–0.54 m/s, each within ±20 % of mean | |
| Smoke test (at rest + in operation) | water-fog generator, video | down onto the needles, then to the low exhausts | |

## 9. Safety checklist

- [ ] PE connected; mains part in a closed enclosure; 24 V fuses fitted.
- [ ] PTC thermal fuse in series; the PTC cannot run without airflow (test it).
- [ ] Refrigerant charge recorded and labelled (R32, A2L, GWP 675, mass); leak test passed.
- [ ] A18 (supply fan not proven) and A19 (supply air after the AHU HEPA) tested (§7).
- [ ] UV lamp in the pass box only runs with both doors closed.
- [ ] DV-101 springs to the bypass with the power off; the bypass stack is away from the fresh-air intake.
- [ ] Every BIBO housing has a change bag fitted; used filters are bagged out, never handled.
- [ ] Emergency stop: the PSU mains switch, within reach.
