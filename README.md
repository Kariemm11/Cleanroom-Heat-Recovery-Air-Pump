# Clean-Room Heat-Recovery Air-Pump Test Rig

**Done by Eng. Kariem Moussa, under the supervision of Dr. Eng. Ahmed Maher**
Department of Pharmaceutical Engineering, German International University (GIU)

A 1.0 × 0.5 m acrylic test rig, 0.5 m high. The first half is the **plant room**. It holds the AHU and the heat-recovery air pump working in parallel. Both are the same units as the earlier 3D model on the project website, with the same parts and layout, scaled to fit. The second half is a **clean room**. It is supplied with 100 % fresh air through a duct riser, three bag-in/bag-out HEPA ceiling terminals and an LAF hood over the vial filler, and the air leaves through three low-level HEPA exhaust terminals. A fresh-air compressor feeds outdoor air to both units, and the exhaust leaves through the air pump's evaporator. Every sensor and actuator is wired through PCB, and a touch-screen HMI runs the rig.

This repository has two parts:

| | What | Where |
|---|---|---|
| **3D simulation** | An interactive, live-running digital twin with HMI, control loops, energy, CO₂, ACH, airborne particles and a contamination containment screen | [`index.html`](index.html) |
| **Build pack** | Everything needed to build the real rig: wiring diagrams, I/O list, PCB and harness, electronics BOM, ESP32-S3 firmware, all equations and sizing (ducts, fans, actuators, refrigerant, electrics), build and commissioning guide, live monitor | [`build-pack/`](build-pack/), [`firmware/`](firmware/) |
| **3D CAD design** | 3D **STEP** (SolidWorks), 3D **DWG** (AutoCAD) and 3D **DXF** of the whole rig, the plant system (AHU + air-pump unit working in parallel), every sub-assembly and every part (212 named, coloured parts in 9 sub-assemblies), plus 2D DXF views of all of them | [`cad/`](cad/) |

![The rig in the simulator](docs/img/rig-overview.jpg)

### Hazardous-material design (October 2026)

The rig is designed for **hazardous material**:
- **100 % fresh air, once through.** The AHU has no mixing box, no recirculation dampers or servo, and no extract deck, core or thermal wheel. No exhaust air ever enters the AHU.
- **The exhaust only pre-cools the fresh air**, through the air-pump unit's non-contact **Cu plate core** (copper plates, surface roughness **Ra ≤ 0.8 µm**). This is the only exhaust path.
- **Every terminal is bag-in/bag-out H14 HEPA:**
  - **three ceiling terminals**: terminal 1 over the room, and terminals 2 + 3 above and just behind the operator;
  - an **LAF hood over the vial filler**;
  - the three low-level exhaust terminals.
- **PT-102 watches the exhaust** before it reaches the air pump. If the exhaust is contaminated, **DV-101** (a three-way diverter) sends it round the air pump through FAN-103B (on a shelf beside the fresh-air compressor) to the same roof stack, so it never touches the Cu core. All exhaust has already passed an H14 BIBO exhaust terminal at the room wall; after the two routes join, an **H13 bag-in/bag-out final filter** on the stack cleans it once more before it leaves. DV-101 is spring return, so it is fail-safe.
- **One exhaust outlet:** both exhausts leave through a single roof stack at the front-right of the plant room, with a backdraft damper on each branch, the H13 final filter above the roof and a rain cap on top. The fresh-air compressor's louvre is the only opening in the outdoor wall.
- **All ducts are rectangular.**
- **The filler and operator stand along the right wall.** Ceiling terminals 2 + 3 blow down over the operator, and exhaust terminal 3 at the foot of the wall behind the operator takes that air straight out, so what the operator sheds goes down and away from the filler. The LAF hood gives the Grade A first air over the product.
- **The staging bench sits beside the pass box.**

### Open the simulator
- **Online:** enable GitHub Pages (Settings → Pages → *Deploy from a branch* → `main` / root). The rig is then live at **https://kariemm11.github.io/Cleanroom-Heat-Recovery-Air-Pump/**.
- **Offline:** open `index.html` in a browser. Everything except the web fonts is in this repository: Three.js is in `assets/vendor/`.
- **Not seeing the latest version?** GitHub Pages lets browsers keep a copy for up to 10 minutes after an update. The page detects an old cached copy and reloads itself. If it still looks old, press **Ctrl+Shift+R** (**Cmd+Shift+R** on a Mac).

---

## What is in the box

| Zone | Contents |
|---|---|
| **Plant room** (x < 0) | **AHU, single deck, 100 % fresh air**: outdoor-air pre-filter, fresh-air plenum (no mixing box, no core), panel + bag filters, **pre-heat coil**, cooling coil, droplet eliminator, **reheat coil**, supply fan, H13 HEPA, attenuator (no humidifier). **ΔP transmitters** on every AHU filter (PDT-103 pre-filter, PDT-104 panel, PDT-105 bag, PDT-102 H13) and across the supply fan (PDT-106), wired to a small **sensor-hub board** with the second I²C mux. A **supply-air station** on the riser, just before the supply enters the clean room, carries TT-105 / MT-105 (temperature + RH), PDT-107 (duct static pressure) and PT-103 (particles after the AHU HEPA). **Heat-recovery air-pump unit** behind it with the non-contact **Cu plate core** (Ra ≤ 0.8 µm), the exhaust-air coil and FAN-103. R32 compressor, receiver, accumulator, 4-way valve and EEV under the AHU. |
| **Fresh air** | **Fresh-air compressor** (centrifugal, PWM speed) behind a wall louvre → header → **all of it through the air-pump unit's Cu core** → AHU intake. A slide-gated branch straight to the AHU is used only for the baseline test. |
| **Supply** | AHU supply → boot → **riser** (FT-102 airflow) → through the partition → ceiling-void duct → **four H14 bag-in/bag-out terminals**: ceiling terminal 1, the **LAF hood** over the filler, and **ceiling terminals 2 + 3** above and just behind the operator. |
| **Exhaust** | **Three low-level H14 BIBO exhaust terminals**: two in the partition and one low on the right wall, right behind the operator → collector → **PT-102** (particles) → **DV-101** → the air-pump unit's Cu core and evaporator → FAN-103 → **H13 final filter** → **common roof stack**. If PT-102 sees contamination: DV-101 → **bypass** → FAN-103B → the same final filter and stack. Nothing returns to the AHU, and nothing is discharged next to the fresh-air intake. |
| **Clean room** (x > 0) | 492.5 × 490 × 395 mm net (V = 0.0953 m³). Human scale inside is about 1:7. It holds a **vial filling machine** along the right wall under its own LAF hood (infeed turntable, conveyor, 4-needle filling with product tank and peristaltic pump, stoppering, outfeed table, open RABS with glove ports, light tower). There is a **pass box** through the front wall beside the door, with interlocked inner and outer doors and a UV cycle, and a **gowned operator** working at the RABS gloves. An **air particle sensor (PT-101)** on the back wall samples the room air and, through a sample tube, an isokinetic probe beside the filling needles. Also a staging bench, LED luminaire, room T + RH, room ΔP and a hinged access door. The filler and the pass box are stand-alone equipment, not wired to the rig PCB. |
| **Controls** | Main controller PCB (ESP32-S3, 3 × ACS712 current sensors, MOSFET drivers, I²C mux 1) on the back wall; the AHU sensor-hub board (I²C mux 2) sits on the AHU casing. Every device is reached by a **flat FR4 PCB strip** with copper tracks. **HMI-101**, a 7-inch touch screen, sits on the front face. A 24 V DC supply powers the rig. |

![Plant room: the AHU and the parallel heat-recovery air-pump unit](docs/img/rig-plant-room.jpg)

## Sensors, actuators and PCB channels

| Tag | Measures / drives | Device | PCB channel |
|---|---|---|---|
| TT-101 / MT-101 | Fresh-air temperature + humidity | SHT31 on the header | I²C mux 1 ch0, 0x44 |
| FT-101 | Fresh-air flow (for **fresh-air fan speed control**) | Omron D6F-W04A1 | ADC1_CH0 · GPIO1 |
| TT-109 | **Fresh air off the Cu core** (shows the non-contact pre-cooling) | DS18B20 at the AHU inlet | 1-Wire A · GPIO15 |
| TT-103 | **Air after pre-heat** | DS18B20 | 1-Wire A · GPIO15 |
| TT-104 | Air off the cooling coil | DS18B20 | 1-Wire A · GPIO15 |
| TT-105 / MT-105 | **Supply-air temperature + humidity** at the supply-air station, just before the clean room | SHT31 on the riser | I²C mux 1 ch1, 0x44 |
| FT-102 | **Final supply airflow** → ACH | Omron D6F-W04A1 in the riser | ADC1_CH1 · GPIO2 |
| PDT-101 | **Clean-room pressure** | Sensirion SDP810-125Pa | I²C mux 1 ch2, 0x25 |
| PDT-102 | **AHU H13 HEPA ΔP** (A09 above 450 Pa) | Sensirion SDP810-500Pa | I²C mux 1 ch3, 0x25 |
| PDT-103 | **AHU pre-filter ΔP** (A15 above 150 Pa) | Sensirion SDP810-500Pa | I²C mux 2 ch0, 0x25 |
| PDT-104 | **AHU panel filter ΔP** (A16 above 150 Pa) | Sensirion SDP810-500Pa | I²C mux 2 ch1, 0x25 |
| PDT-105 | **AHU bag filter ΔP** (A17 above 250 Pa) | Sensirion SDP810-500Pa | I²C mux 2 ch2, 0x25 |
| PDT-106 | **Supply-fan pressure rise** (fan proving, A18) | All Sensors DLHR-L10D | I²C mux 2 ch3, 0x29 |
| PDT-107 | **Supply-duct static pressure** at the supply-air station | Sensirion SDP810-500Pa | I²C mux 2 ch4, 0x25 |
| PT-103 | **Supply-air particles** ≥0.5 µm after the AHU HEPA (A19 above 3 520 /m³) | SPS30 at the supply-air station, isokinetic probe in the riser (indicative) | I²C mux 2 ch5, 0x69 |
| TT-106 / MT-106 | Clean-room temperature + **humidity** | SHT31 | I²C mux 1 ch4, 0x44 |
| PT-101 | **Airborne particles** ≥0.5 µm and ≥5.0 µm: room air and the Grade A fill point | SPS30 ×2 (indicative), 2-port sampling manifold, probe at the needles | I²C mux 1 ch5–6, 0x69 |
| TT-107 | Exhaust air to the air pump | DS18B20 on the exhaust main | 1-Wire B · GPIO16 |
| PT-102 | **Exhaust particles** ≥0.5 µm before DV-101 | SPS30 on the exhaust main (indicative) | I²C mux 1 ch7, 0x69 |
| SP-101 / SP-102 / SP-103 | **GMP classification ports**: fill-point sample / counter exhaust back in / room-centre sample | Ø12 mm capped bulkheads in the back wall for a calibrated ISO 21501-4 counter (2.83 L/min) outside the box; the counts give PT-101 / PT-101A their correction factors (`SET kpt101`, `SET kpt101a`); see the commissioning guide §8 step 5 | not wired |
| TT-108 | Exhaust after the air-pump coil | DS18B20 | 1-Wire B · GPIO16 |
| CT-101 / 102 / 103 | **Current**: compressor / fans / PTC reheat | ACS712-05B on the PCB | ADC1_CH3-5 · GPIO4-6 |
| VT-101 | DC bus voltage | 100 k / 10 k divider | ADC1_CH6 · GPIO7 |
| FAN-101 | Fresh-air compressor speed | 24 V BLDC blower | PWM GPIO38, tach GPIO10 |
| FAN-102 | Supply fan speed | 24 V EC fan | PWM GPIO39, tach GPIO11 |
| FAN-103 / 103B | Exhaust fan: air-pump unit / bypass (DV-101's end switch picks the one that runs) | 2 × 24 V EC fan | PWM GPIO40, tach GPIO12 |
| DV-101 | **Exhaust three-way diverter**: air pump ⇄ FAN-103B bypass (spring return, fail-safe to the bypass) | 24 V spring-return actuator + SPDT end switch | MOSFET GPIO21 |
| CMP-101 / RV-101 / EEV-101 | Air-pump compressor, reversing valve, expansion valve | BLDC driver, relay, stepper | GPIO41 / GPIO42 / GPIO13-14 |
| HTR-101 | Reheat PTC element | 24 V PTC | MOSFET PWM GPIO47 |
| HMI-101 | Touch screen | 7-inch HMI display | UART TX17 / RX18 |

## Control loops (running on the measured values)

| Loop | Sensor → actuator | Purpose |
|---|---|---|
| L1 | FT-102 → FAN-102 | Holds the supply airflow, which sets the clean room's ACH |
| L2 | FT-101 → FAN-101 | **Fresh-air header balance**: FAN-101 delivers what FAN-102 draws (100 % fresh air) |
| L3 | PT-102 → DV-101 | **Contaminated-exhaust diverter** (2-position): above 1 000 /m³ for 5 s → exhaust to the bypass (alarm A06); back to the air pump after 60 s below 300 /m³ |
| L4 | TT-103 (winter) / TT-104 (summer) → CMP-101 | **Coil control**: pre-heat coil as the air-pump condenser in winter, cooling coil as its evaporator in summer |
| L5 | TT-105 → HTR-101 | Final supply temperature: desuperheater reheat first (free in summer), then the PTC trim |
| L6 | MT-106 → cooling-coil set point (summer) | **Room RH limit**: in summer a lower coil set point dehumidifies while MT-106 is above the limit (A04 if it still cannot hold it). There is no humidifier, so in winter the room RH floats (about 17 % with −2 °C outdoor air) |
| L7 | PDT-101 → FAN-103 / 103B | Keeps the clean room at +15 Pa |
| L8 | TT-106 → supply set point of L5 (and the coil set point) | **Clean-room temperature** (cascade, the default): set the room temperature you want and L8 moves the supply set point (winter 12–35 °C, summer 10–26 °C) to hold it. *Fixed supply* switches it off and L5 holds the supply set point you enter |

Each loop can be switched to **Manual** on the HMI's *Control loops* screen. A lost interlock (exhaust diverted to the bypass, or no airflow proven) stops the compressor at once, even inside its 120 s minimum run time.

The AHU is watched by its own alarms: **A15, A16, A17 and A09** when the pre-filter, panel, bag or H13 filter passes its final ΔP (150 / 150 / 250 / 450 Pa), **A18** when FAN-102 runs but PDT-106 shows almost no pressure rise (fan or impeller fault), and **A19** when PT-103 counts more than 3 520 /m³ after the AHU HEPA (HEPA leak or bypass).

![HMI control loops and the 3D screen](docs/img/rig-hmi-loops.jpg)

## Energy reduction, carbon footprint and ACH

- **Current sensors.** CT-101…103 measure the compressor, fan and heater channels, and power = V × I.
- **Baseline.** This is the same rig, 100 % fresh air at the same airflow and set points, with the Cu core bypassed: electric pre-heat in winter, a plain chiller (COP editable) in summer, and electric reheat. The simulator runs it as a live twin and shows the saving all the time.
- **CO₂** = electrical energy × grid emission factor. The default is 0.50 kg CO₂/kWh and it is editable. The HMI shows grams per hour, the cumulative total, the yearly figure for the rig, and an indicative scale-up to a 5 000 m³/h AHU.
- **ACH** = final supply airflow ÷ clean-room **volume** = FT-102 (m³/h) ÷ 0.0953 m³. At the default 6 m³/h that is **62.9 /h**, which is in the ISO 7 range. ACH is a rate per hour, so it must divide by volume. Dividing by floor area would give a speed in m/h, not air changes.

Typical results at the design points, after 2 simulated hours with clean filters ([calculations §10](build-pack/07-engineering-calculations.md)): about **70 % less power in winter** (13.6 W against 45.9 W) and **24 % in summer** (36.8 W against 48.5 W) than the baseline twin at the same 100 % fresh air. A real A/B run of the baseline test agrees with the twin within 0.2 W (45.9 W winter, 48.2 W summer). ACH and room pressure hold their set points, the summer room RH stays under its limit, and the winter room RH floats at about 17 %, with no active alarms.

![Summer, air coloured by temperature, energy screen](docs/img/rig-summer-temperature.jpg)

## Refrigerant circuit: where the R32 comes from and where it is stored

The air pump has one sealed R32 circuit, in the machine compartment under the AHU. In **winter** the compressor sends hot gas through the 4-way valve to the **pre-heat coil**, which acts as the condenser. The liquid then goes through the **liquid receiver**, the **filter-drier** and the **sight glass** to the **expansion valve (EEV)**. It boils in the **exhaust-air coil** of the air-pump unit, which acts as the evaporator, and returns through the **suction accumulator** to the compressor. In **summer** the 4-way valve reverses the flow, so the cooling coil becomes the evaporator and the exhaust-air coil becomes the condenser. The purple refrigerant line in 3D shows this, and its dots reverse direction with the season.

| Question | Answer in this rig |
|---|---|
| Where does the refrigerant come from? | It is charged at commissioning from an R32 cylinder through the two **Schrader charging ports**: liquid side at the receiver outlet, suction side at the accumulator inlet. The charge is weighed in. The design charge is about **40 g**, an estimate for a circuit of about 40 W coil duty; confirm it by weighing and by checking the sight glass and superheat at commissioning. |
| Where is it stored while running? | The charge circulates. The **liquid receiver** holds the surplus liquid, so the coils and the EEV always get liquid in both seasons. The **suction accumulator** catches any liquid the evaporator did not boil off (mode change, defrost), so the compressor only takes in vapour. |
| Where is it stored for service? | It is **pumped down into the receiver** (close the liquid valve and run the compressor), or recovered into a recovery cylinder. R32 is never vented (EU F-gas Regulation 2024/573). |
| What keeps it clean? | The bi-flow **filter-drier** removes moisture and acid. The sight glass shows bubbles (short of charge) and its indicator changes colour if moisture gets in. |
| Safety and climate | R32 is class A2L (mildly flammable) with a GWP of 675, so 40 g is 27 kg CO₂e. That is far below the charge limits for room installations in IEC 60335-2-40. |

The receiver, accumulator, filter-drier, sight glass and charging ports are mechanical refrigerant parts with **no PCB connection**. They are in the STEP model and the BOM. The HMI's *Energy & CO₂ → Air pump + recovery* card lists the refrigerant and its charge.

![R32 circuit: suction accumulator (left) and liquid receiver (right) on the machine compartment](docs/img/rig-refrigerant.jpg)

## Contamination containment strategy

The HMI's **Containment** screen shows ten barriers, each with a live status (✓ OK, ! CHECK, ✕ ACTION) worked out from the sensors. The limits are those of EU GMP Annex 1 (2022) and ISO 14644-1. The clean room is Grade B and the fill point under the RABS is Grade A.

| # | Barrier | How the rig does it | Live check |
|---|---|---|---|
| 1 | Pressure cascade | The clean room is held at +15 Pa over the plant room and the lab, so leaks flow outward. PDT-101 drives the exhaust fans (L7). | ≥ 10 Pa OK, 5–10 Pa CHECK, below 5 Pa ACTION |
| 2 | 100 % fresh air, BIBO HEPA on every terminal | Once-through fresh air; panel + bag + H13 in the AHU, then an H14 bag-in/bag-out HEPA at every supply and exhaust terminal, and an H13 BIBO final filter on the exhaust stack. Used filters are bagged out without being touched. | Supply particle count; PDT-102 above 450 Pa means a loaded filter |
| 3 | Dilution and recovery | The air change rate dilutes what people and the process shed. Recovery to 1 % takes 4.6 ÷ ACH hours. | ≥ 40 ACH OK. At 62.9 ACH the 100:1 recovery takes 4.4 min (Annex 1 guide: 15–20 min) |
| 4 | LAF first air at the fill point (Grade A) | The filler runs under its own LAF hood (H14 BIBO, 100 % fresh air). A 40 × 40 mm first-air nozzle blows it straight down onto the needles at about 0.42 m/s (Annex 1 guidance 0.36–0.54 m/s), so filtered air reaches them first. | PT-101 fill point ≤ 3 520 /m³ (≥0.5 µm) and ≤ 29 /m³ (≥5.0 µm) |
| 5 | Operator and product protection: down-flow over the operator, low-level exhausts | Ceiling terminals 2 + 3 blow down over the operator; exhaust terminal 3 at the foot of the wall behind the operator and the two partition exhausts take the air out at low level. Operator particles go down and away from the filler; the RABS barrier and the LAF hood keep product dust away from the operator. | Shown as pink particles in 3D |
| 6 | Material transfer through the pass box | Two interlocked doors that never open together, with a UV cycle between them. | Door state and transfer count; the inner door adds a short particle burst |
| 7 | People: gowning and glove ports | Grade B gown. Hands enter the RABS only through the glove ports. | Operator particle shedding (editable) |
| 8 | Heat recovery without cross-contamination | The sealed Cu plate core (Ra ≤ 0.8 µm) keeps exhaust and fresh air apart; there is no mixing box and no thermal wheel. | Always OK; the baseline test bypasses the core |
| 9 | Contaminated exhaust: PT-102 → DV-101 → bypass | A release or a leaking exhaust filter throws DV-101: the exhaust goes round the air pump through FAN-103B to the roof stack, never through the Cu core. The HMI shows the normal exhaust in orange and this route in pink. Try it with *Hazard tests* in the controls. | PT-102 against the trip level; DV-101 position; alarm A06 |
| 10 | Monitoring, alert and action limits | PT-101 counts all the time. Alert at 70 % of a limit means investigate; action at the limit means stop filling, clean and re-qualify. | Alarms A10 (alert), A11 (room action) and A12 (fill point action) |

| Grade | At rest ≥0.5 µm | At rest ≥5.0 µm | In operation ≥0.5 µm | In operation ≥5.0 µm | ISO (in operation) |
|---|---|---|---|---|---|
| A | 3 520 | 29 | 3 520 | 29 | ISO 5 |
| B | 3 520 | 29 | 352 000 | 2 930 | ISO 7 |
| C | 352 000 | 2 930 | 3 520 000 | 29 300 | ISO 8 |
| D | 3 520 000 | 29 300 | not set | not set | — |

![Containment screen](docs/img/rig-containment.jpg)

**Particle model.** The clean room is treated as one well-mixed volume:

V · dC/dt = Q<sub>sup</sub> · C<sub>sup</sub> + Q<sub>in</sub> · C<sub>lab</sub> + G − Q<sub>out</sub> · C

- **Supply.** Outdoor air at 2 × 10⁷ /m³ (the pre-filter takes out 10 % at 0.5 µm) passes the bag filter (64 % at 0.5 µm), the AHU's H13 HEPA and an H14 BIBO terminal (each 99.995 % at 0.5 µm). Nothing is recirculated.
- **Exhaust.** After the H14 exhaust terminals PT-102 normally reads only a few particles per m³. A release at the filler or a leaking exhaust filter pushes it over the trip level, and DV-101 sends the exhaust round the air pump through FAN-103B.
- **Ingress.** Lab air at 10⁷ /m³ gets in only when the room pressure falls: Q<sub>in</sub> = 0.08 · e<sup>−ΔP/3 Pa</sup> m³/h, plus any reverse leak.
- **Generation.** G is the particles shed by the operator and the line. The default is 12 000 /min at rig scale, editable as *Particles shed ≥0.5 µm /min*. The pass box adds about 2 500 particles per transfer (a quarter of the 1 L of lab air in the box mixes into the room; the room is 15 Pa above the box) at 10 transfers an hour, whatever the simulation speed.
- **Fill point.** The first air captures 99 % of the room air, so the fill point sees C<sub>sup</sub> + 1 % of C<sub>room</sub>, plus a little from vial handling. The capture falls if the supply airflow drops.

At the defaults, the room reads about 121 000 /m³ (Grade B in operation) and the fill point about 1 500 /m³ (Grade A). Set *Room pressure* to 0 Pa, or raise the shedding, and the alarms and the Containment screen react.

**Containment zones in 3D.** The zones are shown by default, each with a coloured badge: **GRADE A** (green, first air at the fill point), **GRADE B** (blue, the clean room), **PASS BOX** (amber, the airlock) and **UNCLASSIFIED** (grey, the plant room). Each zone is a translucent volume with a floor footprint. Turn them off or on with the *Zones* control at the bottom left of the 3D view, the **Z** key, *Show → Containment zones* or *Show zones in 3D* on the Containment screen. *Contamination particles* shows, in pink, what the operator sheds and what enters through the pass box, carried by the room air to the return grilles.

![Containment zones](docs/img/rig-containment-zones.jpg)

**Pre-count tests in 3D.** The HMI's *Pre-count tests* screen runs the four tests of the commissioning guide (§8 step 6) that come before the ISO 14644-1 count, each one in the 3D view:

- **HEPA leak test:** an H14 filter on a bench test box with a fan and smoke upstream (≥ 10⁷ /m³). The counter probe scans the clean face in overlapping strokes, then the edges and the seal, and paints a map of what it reads. Tick *add a pinhole leak* to see a fail.
- **Room pressure:** a handheld manometer next to PDT-101. Ten minutes to settle and three readings over 5 min (the simulation speeds up), then the door opens: the pressure falls, A02 comes up, and the pressure recovers when the door shuts.
- **LAF speed:** a hot-wire anemometer 20 mm below the 40 × 40 mm nozzle at five points, then at needle height. Pass 0.36–0.54 m/s. Change the supply flow on *Inputs & set points* to see it fail.
- **Smoke test:** water fog at the nozzle edge, beside the needles, near the operator, at the pass-box inner door and at the room door. It goes down and away to the low exhausts. Then 15 min for PT-101 to come back to normal.

Each test ends PASS or FAIL with its readings in the results table. *Run all four* runs them in order. The test gear is display only and is not in the CAD files.

![PT-101 particle counter and its fill-point probe](docs/img/rig-particle-sensor.jpg)

## Using the simulator

- **Drag** to orbit, **scroll/pinch** to zoom, **shift-drag** to pan. Views: Iso / Front / Top / Plant room / Clean room / HMI. **Click the 3D screen** to open the HMI.
- **Air colour**: *By stream* (fresh blue, exhaust orange, supply teal) or *By temperature*, a cold → 21 °C → hot scale driven by the live air states.
- **Every design value is editable**: airflow, the Cu core effectiveness, the PT-102 trip and reset levels, the room RH limit (summer) and pressure, the **filter loading** (0–150 %: every AHU filter from clean to its final ΔP and beyond, with the fan speed and power that follow), heat gain, particles shed in the room, outdoor °C/RH, the **room temperature set point**, coil and supply set points, lab temperature, envelope UA, bus voltage, grid factor, baseline COP and hours per year. *Temperature control* chooses **Room set point** (L8) or **Fixed supply**.
- **Inputs & set points** (HMI tab next to Overview): every input and set point in one table, winter and summer side by side, with the unit, the allowed range and the live reading next to each, plus the mode switches, hazard tests and simulation speed. It follows the side panel both ways. *Copy all inputs* pastes into Excel or Word; *Inputs → CSV* saves a file.
- **Hazard tests**: *Powder release at the filler* (60 s) and *Exhaust HEPA leak* show PT-102 tripping DV-101 and the exhaust going round the air pump (pink on the HMI). *AHU HEPA leak* lets 0.5 % of the supply past the H13: PT-103 at the supply-air station climbs above 3 520 /m³ and raises A19.
- **Supply fan on its curve**: FAN-102 works against the supply path's pressure drop (filters, coils, H14 terminals, ducts), so as the filters load its speed, pressure rise (PDT-106) and power go up. All of its power ends up as heat in the supply air (2.2 K clean, more when loaded); the controller learns that fan heat and aims the coil that much lower.
- **HMI screens**: Overview mimic, **Inputs & set points**, Sensors (live, with device and PCB channel), Control loops (auto/manual), Energy & CO₂, **Containment**, **Pre-count tests**, Trends, Alarms and **Data log**. The HMI head has *Copy values* (paste any screen into Excel or Word), *Save PNG* (any screen as an image) and *Full screen* (Esc to leave; the hidden 3D view is not drawn meanwhile).
- **Trends**: 20 graphs against simulated time (one sample every 2 s, the last 12 h kept; window 5 min, 15 min, 1 h, 4 h or 12 h): supply and room temperature with their set points, the fresh-air path, the exhaust side, humidity, electrical power vs. the baseline twin, saving %, heat moved by the Cu core, air-pump COP/EER, energy, CO₂, airflows, ACH, the AHU filter ΔPs (pre, panel, bag, H13) with their final values, the supply-fan rise and the duct static pressure, supply particles after the AHU HEPA (PT-103), room pressure, room and fill-point particles (with the Annex 1 Grade B and A limits), PT-102 with its trip and reset levels, and every actuator output. Dashed lines are set points and limits and follow the values you enter; the legends show the live values. *Freeze* holds the graphs still while the rig keeps running, each graph has *PNG* and *enlarge*, and *All graphs → PNG* / *Graph data → CSV* export the window. The plotted values were checked against the model data: every line reads back within 1 pixel.
- **Data log**: records 56 columns (every sensor, actuator, set point and KPI) in simulated time, every 0.1 s to 1 h (quick buttons 1 s … 5 min), with an optional *stop after* duration. *Download log (PDF)* makes a report with the project logo, your title, name, supervisor, institution and notes, the key results, the set points, min / mean / max of every quantity, the graphs drawn from the logged rows and the logged values in tables; *Download snapshot (PDF)* gives every reading at that moment, the alarms and the graphs. The same data is available as CSV for Excel, MATLAB or Python. The reports say on every page that the data is simulated, not measured.
- **Readings in 3D**: the *Readings* control at the bottom left of the 3D view switches the live sensor values between **Hide**, **Show** and **Large**. Large is meant for showing the rig to an audience or on a projector. Press **R** to cycle through them. Large also enlarges the zone badges.
- **Air flow in ducts**: a glowing core inside every duct shows the air moving, with chevrons that travel downstream. Their speed follows that duct's live airflow, and their colour follows the air colour mode, by stream or by temperature. Switch it with *Duct air* Off/On at the bottom left of the 3D view, the **D** key or *Show → Air flow in ducts*. It is hidden automatically when a duct carries no air, for example the air-pump lane in the baseline test.
- **PCB wiring**: the harness of flat FR4 strips from the main PCB to every sensor and actuator, with its moving signal pulses, starts **hidden** so every part of the rig stays in view for an audience. Show it with *Wiring* Off/On at the bottom left of the 3D view, the **W** key or *Show → PCB wiring*. Its label shows only while the wiring is shown. The CAD export always includes the harness.

  ![Air flowing in the ducts: fresh air (blue), return (orange), supply riser and ceiling duct (teal)](docs/img/rig-duct-air.jpg)
- **Pull-tabs**: *Hide controls* on the left edge of the top-right panel and *Hide HMI-101* on top of the bottom dock slide each panel away, so the 3D view fills the screen. The same tabs bring them back, and clicking the 3D HMI screen also reopens the dock.
- **Share / QR** saves the current setup in a link, for example:
  `index.html?season=summer&flow=8&oat=38&rec=base&color=temp&hide=ribbon`. Add `read=big` for large readings, `zones=off` to start without the zones, `duct=off` without the duct air or `wire=on` with the PCB wiring shown.

![Presenting: both panels hidden, large readings](docs/img/rig-presentation.jpg)

![Trends](docs/img/rig-trends.jpg)

## The CAD model (SolidWorks, AutoCAD)

- [`cad/cleanroom-rig-assembly.step`](cad/cleanroom-rig-assembly.step) is the whole rig as an AP214 STEP file in **mm**. It has **9 sub-assemblies, 212 named parts (343 coloured bodies) and 1 564 solids**, and the overall size is 1057 × 676 × 561 mm (the height includes the common roof stack with its H13 final filter; the depth includes collector C outside the back wall). It includes the PT-101 particle counter (probe, sample tube, PCB strip), the AHU's ΔP transmitters with their impulse tubes and sensor-hub board, the supply-air station (TT/MT-105, PDT-107, PT-103) and the R32 receiver, accumulator, filter-drier, sight glass and charging ports.
- [`cad/step/`](cad/step/) holds one STEP file per sub-assembly: enclosure, AHU, heat-recovery air-pump unit, fresh-air compressor, ductwork, clean room, exhaust safety (PT-102, DV-101, FAN-103B bypass), controls and HMI, PCB wiring harness.
- [`cad/plant-system-AHU-and-air-pump-in-parallel.step`](cad/plant-system-AHU-and-air-pump-in-parallel.step) is **the plant on its own**: the AHU and the heat-recovery air-pump unit working in parallel on one R32 circuit, with the fresh-air compressor, the exhaust safety train and the ducts that join them.
- [`cad/parts/`](cad/parts/) has **one STEP file per part** (201), sorted by sub-assembly.
- [`cad/dwg/`](cad/dwg/) has the **3D DWG files for AutoCAD** (AutoCAD 2018 format, mm, Z up): the whole rig, the plant system, every sub-assembly and every part. Each part is a block on its sub-assembly's layer, in its own colour. [`cad/dxf3d/`](cad/dxf3d/) has the same set as 3D DXF.
- [`cad/dxf/`](cad/dxf/) has the **2D drawings as DXF** (layers VISIBLE, HIDDEN, TEXT, BORDER; mm; first-angle front / top / right-side views): the whole rig, each sub-assembly, every part, and the flat cutting profiles of the 9 acrylic panels. [`cad/drawings/rig-2D-views.pdf`](cad/drawings/rig-2D-views.pdf) collects the assembly and sub-assembly sheets.
- [`cad/BOM.csv`](cad/BOM.csv) lists every part with its size and material.
- [`cad/drawings/enclosure-GA.pdf`](cad/drawings/enclosure-GA.pdf) is the acrylic **fabrication drawing**: panel views, every cut-out with its position, and the cut list.

How to open it in SolidWorks, and how to rebuild it, is in [`cad/README.md`](cad/README.md).

![Enclosure drawing](docs/img/enclosure-drawing.jpg)

## Build the real rig

The [`build-pack/`](build-pack/README.md) holds everything needed to build it:
- **Wiring:** diagrams, the I/O list, and the PCB and harness pin-outs.
- **Parts:** the electronics BOM.
- **Firmware:** the [`firmware/`](firmware/README.md) for the ESP32-S3, with 7 PI loops (including the L8 room-temperature cascade) and the L3 exhaust diverter, interlocks, alarms, energy and CO₂, the HMI and JSON telemetry. It comes with unit tests.
- **Calculations:** the [engineering calculations](build-pack/07-engineering-calculations.md), covering every equation of the model, duct sizing, fan selection, actuator sizing, the refrigerant circuit and electrical sizing. They are generated by `node tools/calc-report.js` from the simulator's own model.
- **Commissioning:** the commissioning guide and a Web Serial live monitor.

## Repository layout

```
index.html                  simulator page (layout, HMI dock, controls)
assets/js/rig-model.js      plant physics + 7 PI loops + energy/CO₂ + particles (runs in Node too)
assets/js/rig.js            3D scene: earlier AHU + air-pump geometry, rig, air, PCB, HMI
assets/js/share.js          link / QR sharing of the current settings
cad/                        STEP assembly, sub-assemblies, per-part STEP, DXF (2D), BOM, drawings, geometry source
tools/export_geometry.js    dumps the simulator's solids to cad/rig-geometry.json
tools/build_cad.py          rebuilds them as STEP solids (CadQuery / OpenCascade)
tools/make_drawings.py      enclosure fabrication drawing
```

When `assets/js/rig.js` changes, bump the build stamp in three places: `BUILD` in `rig.js`, `data-build` on `#app` in `index.html`, and the `?b=` on the script tags. A browser holding an older page then reloads it instead of mixing old and new files. The stamp is the date and the update number of that day, for example `2026-10-21-1`; the PDF reports show it as "Simulator version 2026-10-21 update 1".

The physics model runs headless for testing: `node -e "const R=require('./assets/js/rig-model.js'); const m=R.create(); for(let i=0;i<12000;i++) R.step(m,0.05); console.log(m.kpi)"`.
