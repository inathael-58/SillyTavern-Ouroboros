// Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { launcherLook, LAUNCH_SIZE, LAUNCH_SHAPES } from '../launcher.js';

test('the floating button look falls back to the defaults on anything odd', () => {
    assert.deepEqual(launcherLook(undefined), { size: LAUNCH_SIZE.def, shape: 'circle' });
    assert.deepEqual(launcherLook({ launcherSize: 'big', launcherShape: 'star' }), { size: LAUNCH_SIZE.def, shape: 'circle' });
    assert.equal(launcherLook({ launcherSize: 5 }).size, LAUNCH_SIZE.min);
    assert.equal(launcherLook({ launcherSize: 500 }).size, LAUNCH_SIZE.max);
    assert.equal(launcherLook({ launcherSize: '57.4' }).size, 57);
    for (const shape of LAUNCH_SHAPES) assert.equal(launcherLook({ launcherShape: shape }).shape, shape);
});
