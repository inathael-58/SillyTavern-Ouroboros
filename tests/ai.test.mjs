// Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { ask, usageToday } from '../ai.js';

/** A stand-in SillyTavern: the main API refuses, the "Gemini" profile answers. */
function fakeST({ mainReply = "I'm sorry, but I can't help with that.", profileReply = { content: '{"ok":true}', reasoning: '' } } = {}) {
    globalThis.SillyTavern = {
        getContext: () => ({
            generateRaw: async () => mainReply,
            ConnectionManagerRequestService: {
                getSupportedProfiles: () => [{ id: 'p1', name: 'Gemini' }],
                sendRequest: async () => profileReply,
            },
        }),
    };
}

function fakeStorage() {
    const map = new Map();
    globalThis.localStorage = {
        getItem: k => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => map.set(k, String(v)),
        removeItem: k => map.delete(k),
    };
    return map;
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
    assert.equal(res.reasoningChars, 0);
    assert.equal(res.reasoningSeen, true);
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

test('ask() records numeric-only reasoning and answer stats in usageToday()', async () => {
    const store = fakeStorage();
    const secret = 'TOP_SECRET_TWIST_NEVER_STORE';
    fakeST({ profileReply: { content: '{"ok":true}', reasoning: secret } });
    const res = await ask({
        role: 'architect', source: 'p1', system: 'sys', user: 'usr', maxTokens: 100, timeoutSec: 5,
        accept: out => JSON.parse(out),
    });
    assert.equal(res.reasoningChars, secret.length);
    assert.equal(res.outChars, 11);
    assert.equal(res.reasoningSeen, true);
    const saved = usageToday().roles.architect;
    assert.equal(saved.reasoningChars, secret.length);
    assert.equal(saved.last.reasoningChars, secret.length);
    assert.equal(saved.last.outChars, 11);
    assert.equal(saved.last.reasoningSeen, true);
    assert.equal(saved.last.label, 'Gemini');
    assert.ok(!store.get('ouroboros_usage').includes(secret), 'reasoning text must never be persisted');
});

test('main API marks reasoning hidden unless inline <think> tags are present', async () => {
    fakeStorage();
    fakeST({ mainReply: '{"ok":true}' });
    const plain = await ask({
        role: 'scout', source: 'main', system: 's', user: 'u', maxTokens: 100, timeoutSec: 5,
        accept: out => JSON.parse(out),
    });
    assert.equal(plain.reasoningChars, 0);
    assert.equal(plain.reasoningSeen, false);

    fakeST({ mainReply: '<think>deep thought</think>{"ok":true}' });
    const inline = await ask({
        role: 'architect', source: 'main', system: 's', user: 'u', maxTokens: 100, timeoutSec: 5,
        accept: out => JSON.parse(out.replace(/<think>[\s\S]*?<\/think>/, '')),
    });
    assert.equal(inline.reasoningChars, 12);
    assert.equal(inline.outChars, 11);
    assert.equal(inline.reasoningSeen, true);
});

