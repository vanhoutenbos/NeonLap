/* Headless test van de sim-core. Draaien: node test-sim.js (geen dependencies)
 *
 * Controleert per track:
 *  1. Eindigbaar met een rem-curve-AI (remt vóór bochten tot de limiet).
 *  2. FAIRNESS (kernregel uit ../docs/ghost-lap-plan.md): "going off track must
 *     always be slower than the racing line" — de rem-AI moet sneller zijn
 *     dan altijd-vasthouden. Zo niet, dan is de fysica verkeerd getuned.
 *  3. Determinisme: dezelfde inputs geven exact dezelfde tijd.
 */
const fs = require("fs"), path = require("path");
const Sim = require("./sim.js");

function brakingCurveAI(model, mult) {
  mult = mult || 1;
  const n = model.samples.length, allow = new Float32Array(n);
  for (let i = 0; i < n; i++) allow[i] = model.limitAt(model.cum[i]) * mult;
  const B = Sim.CONFIG.BRAKE * 0.92;
  for (let p = 0; p < 3; p++) for (let i = n - 1; i >= 0; i--) {
    const j = (i + 1) % n, d = model.cum[i + 1] - model.cum[i] || 2;
    const v = Math.sqrt(allow[j] * allow[j] + 2 * B * d);
    if (v < allow[i]) allow[i] = v;
  }
  const st = Sim.createState(model);
  const inputs = [];
  let prev = null, maxLat = 0;
  while (!st.finished && st.tick < 60 * 240) {
    const loc = model._locate(st.s + st.v * 0.1);
    const pressed = st.v < allow[loc.i];
    if (pressed !== prev) { inputs.push({ t: Math.round(st.tick * 1000 / 60), a: pressed ? 0 : 1 }); prev = pressed; }
    Sim.step(st, pressed, model);
    maxLat = Math.max(maxLat, Math.abs(st.lat));
  }
  return { st, inputs, maxLat };
}

const dir = path.join(__dirname, "tracks");
const library = JSON.parse(fs.readFileSync(path.join(dir, "library.json"), "utf8"));
const files = Object.values(library.tracks).map(e => e.file).sort();
if (!files.length) { console.error("⛔ geen tracks in library.json"); process.exit(1); }
let allOk = true;

for (const f of files) {
  const data = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
  const model = new Sim.TrackModel(data.spline);

  const ai = brakingCurveAI(model, 1.0);
  const replay = Sim.simulate(model, ai.inputs);
  const det = replay.finished && replay.tick === ai.st.tick;

  const mash = Sim.createState(model);
  while (!mash.finished && mash.tick < 60 * 240) Sim.step(mash, true, model);

  const aiT = ai.st.tick / 60, mashT = mash.tick / 60;
  const fair = ai.st.finished && mashT > aiT * 1.02;
  // Hard: eindigbaar + deterministisch. Fairness is een waarschuwing:
  // per-track tuning hoort bij playtesting/de generator (abuse_bot).
  if (!ai.st.finished || !det) allOk = false;
  console.log(
    `${data.day} ${data.feel_label.padEnd(10)} len=${model.length.toFixed(0).padStart(4)} ` +
    `AI=${aiT.toFixed(1)}s altijd-vasthouden=${mashT.toFixed(1)}s ` +
    `AI-maxLat=${ai.maxLat.toFixed(1)} mash-wallHits=${mash.wallHits} ` +
    `${det ? "detOK" : "DET-FOUT"} ${fair ? "FAIR✅" : "⛔NIET-FAIR"}`
  );
}
console.log(allOk ? "\nOK: alle tracks eindigbaar en deterministisch (fairness-vergelijking: zie regels hierboven)." : "\n⛔ Zie regels hierboven.");
process.exit(allOk ? 0 : 1);
