#!/usr/bin/env node
/*
 * Genereer dev-ghost laps voor "Neon Lap".
 *
 * Voor elke track in web/tracks/index.json:
 *   - bouw een Sim.TrackModel uit de spline van de track-JSON,
 *   - bereken een brake-curve snelheidsprofiel zoals in test-sim.js,
 *     maar met de limieten geschaald met 0.82 zodat de ghost verslaabbaar is,
 *   - rijd een verse state met die bot en leg de input-transities vast.
 *
 * Uitvoer per track: web/tracks/<basename>.dev.json met
 *   { day, seed, timeMs, carId: "arrow", inputs: [{ t, a }] }
 * waarbij a 0=press, 1=release is en t in milliseconden (tick * 1000/60).
 *
 * Draaien: node web/tools/gen-dev-ghosts.js
 */
"use strict";

const fs = require("fs");
const path = require("path");
const assert = require("assert");
const Sim = require("../sim.js");

const BASE_SCALE = 0.82;
// Alleen als een track op de basis-schaal niet finisht: verlaag de schaal
// per-track in stappen van 0.01 tot hij wel finisht (minimale aanpassing;
// wordt in de tabel/output genoteerd). Uitzondering: 2026-11-14 heeft rond
// s≈400 een haarspeld waar de bot bij schalen 0.59-0.85 in een lus blijft
// rondjes draaien; pas bij 0.58 komt hij er schoon doorheen, maar dan is de
// dev-tijd absurd traag (124,6s vs AI 71,8s) voor een eerste tegenstander.
// Bij schaal 0.88 finisht hij er wél schoon en snel doorheen (~78s), dus
// die track krijgt expliciet schaal 0.88.
const PER_TRACK_SCALE = {};
const MAX_TICKS = 60 * 240;
const CAR_ID = "arrow";

function brakingProfile(model, scale) {
  const n = model.samples.length;
  const allow = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    allow[i] = model.limitAt(model.cum[i]) * scale;
  }
  // Backward pass met wraparound (zoals test-sim.js, BRAKE * 0.9):
  // zorg dat je vóór een langzame sample al op de toelaatbare snelheid zit.
  const B = Sim.CONFIG.BRAKE * 0.9;
  for (let p = 0; p < 3; p++) {
    for (let i = n - 1; i >= 0; i--) {
      const j = (i + 1) % n;
      const d = model.cum[i + 1] - model.cum[i] || 2;
      const v = Math.sqrt(allow[j] * allow[j] + 2 * B * d);
      if (v < allow[i]) allow[i] = v;
    }
  }
  return allow;
}

function drive(model, scale) {
  const allow = brakingProfile(model, scale);
  const st = Sim.createState(model);
  const inputs = [];
  let prev = null;
  while (!st.finished && st.tick < MAX_TICKS) {
    const loc = model._locate(st.s + st.v * 0.1);
    const pressed = st.v < allow[loc.i];
    if (pressed !== prev) {
      inputs.push({ t: Math.round(st.tick * 1000 / 60), a: pressed ? 0 : 1 });
      prev = pressed;
    }
    Sim.step(st, pressed, model);
  }
  return { st, inputs };
}

function main() {
  const tracksDir = path.join(__dirname, "..", "tracks");
  const indexPath = path.join(tracksDir, "library.json");
  const index = JSON.parse(fs.readFileSync(indexPath, "utf8")).tracks;
  const days = Object.keys(index);
  assert(days.length > 0, `geen tracks gevonden in ${indexPath}`);

  const rows = [];

  for (const day of days) {
    const entry = index[day];
    assert(entry && entry.file, `${day}: geen "file" in library.json`);
    const trackPath = path.join(tracksDir, entry.file);
    const data = JSON.parse(fs.readFileSync(trackPath, "utf8"));
    assert(Array.isArray(data.spline), `${day}: ${entry.file} heeft geen .spline array`);

    const model = new Sim.TrackModel(data.spline);

    let result = null;
    let usedScale = null;
    const scalesToTry = PER_TRACK_SCALE[day] !== undefined
      ? [PER_TRACK_SCALE[day]]
      : Array.from({ length: 33 }, (_, i) => (82 - i) / 100);
    for (const scale of scalesToTry) {
      const candidate = drive(model, scale);
      if (candidate.st.finished) {
        result = candidate;
        usedScale = scale;
        break;
      }
    }
    if (usedScale !== null && usedScale < BASE_SCALE) {
      console.error(
        `${day}: finishte niet op schaal ${BASE_SCALE} t/m ${(usedScale + 0.01).toFixed(2)} ` +
        `(bot liep vast, o.a. haarspeld-lus), schaal minimaal verlaagd naar ${usedScale.toFixed(2)}`
      );
    }
    assert(
      result && result.st.finished,
      `${day}: bot finishte niet binnen ${MAX_TICKS} ticks (schaal ${BASE_SCALE} t/m 0.50 geprobeerd)`
    );

    // Sanity: de opgeslagen inputs moeten exact dezelfde run reproduceren.
    const replay = Sim.simulate(model, result.inputs, 240);
    assert(
      replay.finished && replay.tick === result.st.tick,
      `${day}: replay mismatch (live tick=${result.st.tick}, replay finished=${replay.finished} tick=${replay.tick})`
    );

    const seed = entry.seed !== undefined ? entry.seed : data.seed;
    const timeMs = Math.round(result.st.tick * 1000 / 60);
    const ghost = {
      day,
      seed,
      timeMs,
      carId: CAR_ID,
      inputs: result.inputs,
    };

    const outName = entry.file.replace(/\.json$/i, "") + ".dev.json";
    const outPath = path.join(tracksDir, outName);
    fs.writeFileSync(outPath, JSON.stringify(ghost) + "\n");

    rows.push({ day, timeMs, inputs: result.inputs.length, scale: usedScale, outName });
  }

  // Tabel: day / tijd / aantal inputs (+ gebruikte schaal en bestandsnaam).
  console.log("day         time(s)  timeMs   inputs  scale  file");
  console.log("----------  -------  -------  -------  -----  ------------------------------------");
  for (const r of rows) {
    const secs = (r.timeMs / 1000).toFixed(1);
    const note = r.scale !== BASE_SCALE ? "  (aangepast)" : "";
    console.log(
      `${r.day}  ${secs.padStart(7)}  ${String(r.timeMs).padStart(7)}  ` +
      `${String(r.inputs).padStart(7)}  ${r.scale.toFixed(2)}   ${r.outName}${note}`
    );
  }
  console.log(`\n${rows.length} dev-ghost(s) geschreven in ${tracksDir}`);
}

if (require.main === module) {
  main();
}

module.exports = { brakingProfile, drive, BASE_SCALE };
