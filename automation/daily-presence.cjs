'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const names = {
  OFFLINE: 'Desconectado', AVAILABLE: 'Disponible', ON_QUEUE: 'En la cola',
  AWAY: 'Ausente', BUSY: 'Ocupado', MEAL: 'Comida', BREAK: 'Descanso',
  TRAINING: 'Capacitación', MEETING: 'Reunión', IDLE: 'En espera',
  INTERACTING: 'Interactuando', NOT_RESPONDING: 'No responde',
  OFF_QUEUE: 'Fuera de cola', COMMUNICATING: 'Comunicando'
};
function validate(payload,expectedMonth='2026-12') {
  assert.equal(payload.kind, 'daily-presence');
  const ctx=require('./period-contract.cjs').monthContext(payload.cutoff,expectedMonth);
  assert.equal(payload.month,ctx.month);
  assert.equal(payload.days.length, Number(payload.cutoff.slice(8)));
  let expected;
  for (const [i, day] of payload.days.entries()) {
    assert.equal(day.date, payload.month + '-' + String(i + 1).padStart(2, '0'));
    const ids = new Set(day.rows.map(row => row[0]));
    assert.ok(ids.size && ids.size === day.rows.length);
    if (expected) assert.deepEqual(ids, expected);
    expected = ids;
    for (const [id, name, values] of day.rows) {
      assert.ok(typeof id === 'string' && id && typeof name === 'string' && name && Array.isArray(values));
      for (const [type, state, ms] of values) {
        assert.ok(['P', 'R'].includes(type) && typeof state === 'string' && state && Number.isSafeInteger(ms) && ms >= 0);
      }
    }
  }
}
function build({cutoff, roster, reports,targetMonth='2026-12'}) {
  const ids = new Set(roster.datos.map(row => row.agente_id));
  assert.equal(ids.size, roster.datos.length);
  const days = reports.map(({date, batches}) => {
    const start = Date.parse(date + 'T00:00:00-04:00');
    const rows = batches.flatMap(({chunk, r}) => {
      assert.equal(Date.parse(r.inicio), start);
      assert.equal(Date.parse(r.fin_exclusivo), start + 86400000);
      assert.equal(r.zona_horaria, 'America/Caracas');
      assert.equal(r.unidad_duraciones, 'segundos');
      assert.equal(chunk.length, new Set(chunk).size);
      assert.deepEqual(chunk.slice().sort(), r.datos.map(x => x.agente_id).sort());
      return r.datos.map(row => {
        const values = [];
        for (const [field, type] of [['presencia_general', 'P'], ['estado_enrutamiento', 'R']]) {
          assert.ok(Array.isArray(row[field]));
          for (const {estado, duracion_s} of row[field]) {
            assert.ok(Number.isFinite(duracion_s) && duracion_s >= 0);
            values.push([type, names[estado] ?? estado, Math.round(duracion_s * 1000)]);
          }
        }
        return [row.agente_id, row.agente, values];
      });
    });
    assert.deepEqual(new Set(rows.map(row => row[0])), ids);
    return {date, rows};
  });
  const payload = {kind: 'daily-presence', month: cutoff.slice(0, 7), cutoff, days};
  validate(payload,targetMonth);
  return payload;
}
module.exports = {build, validate};
if (require.main === module) {
  const [input, output] = process.argv.slice(2);
  const payload = build(JSON.parse(fs.readFileSync(input, 'utf8')));
  fs.writeFileSync(output, JSON.stringify(payload), {mode: 0o600});
}
