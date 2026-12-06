// Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { ask } from '../ai.js';

/** A stand-in SillyTavern: the main API refuses, the "Gemini" profile answers. */
function fakeST() {
    globalThis.SillyTavern = {
        getContext: () => ({
            generateRaw: async () => "I'm sorry, but I can't help with that.",
            ConnectionManagerRequestService: {
                getSupportedProfiles: () => [{ id: 'p1', name: 'Gemini' }],
                sendRequest: async () => ({ content: '{"ok":true}', reasoning: '' }),
            },
        }),
    };
}

test('ask() reports each API it tries, the backup included', async () => {
    fakeST();
    const tries = [];
    const res = await ask({
        source: 'main', backup: 'p1', system: 's', user: 'u', maxTokens: 100, timeoutSec: 5,
        accept: out => JSON.parse(out), onTry: t => tries.push(t),
    });
    assert.deepEqual(res.value, { ok: true });
    assert.equal(res.usedBackup, true);
    assert.deepEqual(tries, [
        { label: 'API หลักของ ST', backup: false, attempt: 1 },
        { label: 'Gemini', backup: true, attempt: 1 },
    ]);
});

test('a broken onTry never breaks the call', async () => {
    fakeST();
    const res = await ask({
        source: 'p1', system: 's', user: 'u', maxTokens: 100, timeoutSec: 5,
        accept: out => JSON.parse(out), onTry: () => { throw new Error('ui gone'); },
    });
    assert.deepEqual(res.value, { ok: true });
});
