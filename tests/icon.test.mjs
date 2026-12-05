// Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { ouroMark, headPath, mouthAhead } from '../icon.js';

const numbers = d => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

test('the mark is one inline SVG coloured by the theme, hidden from screen readers', () => {
    const svg = ouroMark('x');
    assert.match(svg, /^<svg class="ouro-mark x" viewBox="0 0 24 24"/);
    assert.match(svg, /fill="currentColor"/);
    assert.match(svg, /aria-hidden="true"/);
    assert.equal((svg.match(/<path /g) ?? []).length, 2, 'body, then head with the eye');
    const all = numbers(svg.replace(/viewBox="[^"]*"/, '').replace(/class="[^"]*"/, ''));
    assert.ok(all.every(Number.isFinite));
    for (const d of svg.match(/ d="[^"]*"/g)) for (const n of numbers(d.replace(/a[^MZ]*/g, ""))) assert.ok(n >= 0 && n <= 24, `inside the 24 box: ${n}`);
});

test('the ring head sits on the ring it is given and scales with it', () => {
    const d = headPath({ cx: 60, cy: 60, r: 52, at: -95, k: 2.6 });
    const xy = numbers(d.replace(/a[^MZ]*/g, ''));
    for (let i = 0; i + 1 < xy.length; i += 2) {
        const dist = Math.hypot(xy[i] - 60, xy[i + 1] - 60);
        assert.ok(dist > 52 - 2.5 * 2.6 && dist < 52 + 3 * 2.6, `point ${xy[i]},${xy[i + 1]} is on the ring`);
    }
    assert.ok(mouthAhead(52, 2.6) > 0 && mouthAhead(52, 2.6) < 10);
});
