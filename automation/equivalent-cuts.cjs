'use strict';
const assert = require('node:assert/strict');
function validate(cuts) {
  assert.equal(cuts.kind, 'equivalent-cuts');
  assert.match(cuts.cutoff, /^2026-12-(0[1-9]|[12][0-9]|3[01])$/);
  const count = Math.min(30, Number(cuts.cutoff.slice(8)));
  const metric = value => assert.ok(value === null || Number.isFinite(value) && value >= 0);
  for (const month of ['11','12']) {
    const part = cuts.months[month], prefix = '2026-' + month + '-';
    assert.equal(part.from, prefix + '01');
    assert.equal(part.to, prefix + String(count).padStart(2,'0'));
    assert.equal(part.days.length, count);
    part.days.forEach((day, i) => {
      assert.equal(day.date, prefix + String(i + 1).padStart(2,'0'));
      for (const key of ['message','voice','thor']) metric(day[key]);
    });
    for (const channel of ['message','voice']) {
      for (const key of ['offered','sla','abandonment']) metric(part.support[channel][key]);
    }
    metric(part.recontacts);
  }
}
module.exports = {validate};
