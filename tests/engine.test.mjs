// Run: npm test
// The prompts are laid out for providers that cache a prompt's opening: what stays the same from call
// to call comes first, so two calls a few messages apart share a long common start.
import test from 'node:test';
import assert from 'node:assert/strict';
import { initEngine, weaveNow, scheduleScout } from '../engine.js';
import { newState } from '../lib.js';

const sent = [];
const overrides = [];
const chat = [];
const say = (n, user) => chat.push({ name: user ? 'User' : 'Bot', is_user: !!user, mes: `ข้อความที่ ${n}: เรื่องเดินต่อไปอีกนิด`, swipe_id: 0 });
for (let i = 0; i < 12; i++) say(i, i % 2 === 1);

const fates = [
    { id: 'A', layer: 'main', tone: 'bright', truth: 'a', twists: ['t'], ending: 'e', scent: 'x', shadow: 'y', needs: [], score: 60, harm: [] },
    { id: 'B', layer: 'main', tone: 'bittersweet', truth: 'b', twists: ['t'], ending: 'e', scent: 'x', shadow: 'y', needs: [], score: 50, harm: [] },
    { id: 'C', layer: 'main', tone: 'dark', truth: 'c', twists: ['t'], ending: 'e', scent: 'x', shadow: 'y', needs: [], score: 40, harm: [] },
];

globalThis.SillyTavern = {
    getContext: () => ({
        chat,
        characters: [{ name: 'Bot', description: 'ตัวละครที่มีคำบรรยายยาวพอสมควร '.repeat(20) }],
        characterId: 0,
        name1: 'User',
        powerUserSettings: { persona_description: 'ผู้เล่น' },
        chatMetadata: {},
        substituteParams: t => t,
        CONNECT_API_MAP: { deepseek: { selected: 'openai', source: 'deepseek' } },
        ConnectionManagerRequestService: {
            getSupportedProfiles: () => [{ id: 'p1', name: 'DeepSeek', api: 'deepseek', model: 'deepseek-v4-pro' }],
            sendRequest: async (_id, messages, _max, _opts, override) => {
                sent.push(messages);
                const isScout = messages[0].content.includes('continuity scout');
                overrides.push({ role: isScout ? 'scout' : 'architect', override });
                return { content: JSON.stringify(isScout ? { new: [], paid: [] } : { fates: sent.length > 1 ? [] : fates, beat: 'b', pace: 'keep', tensions: [] }), reasoning: '' };
            },
        },
    }),
};

const st = newState({ size: 'medium', moods: ['โรแมนติก', 'ตลก'] });
st.startedAt = 0;
const settings = {
    enabled: true, architectSource: 'p1', architectBackup: '', architectEffort: 'max', architectMaxTokens: 8000, architectBudget: 6000,
    scoutSource: 'p1', scoutBackup: '', scoutEffort: 'high', scoutMaxTokens: 2000, timeoutSec: 5, every: 0, noRush: false, language: 'th',
};
initEngine({
    settings: () => settings, state: () => st, save() {}, changed() {}, generating: () => false,
    chatId: () => 'c1', diag() {}, onLeak() {}, lore: () => [], notify() {},
});

const common = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i; };

test('two Architect passes a few messages apart share the card and the wishes at the start', async () => {
    await weaveNow('manual');
    for (let i = 12; i < 16; i++) say(i, i % 2 === 1);
    await weaveNow('manual');
    const arch = sent.filter(m => !m[0].content.includes('continuity scout'));
    assert.equal(arch.length, 2);
    const [a, b] = arch.map(m => m[1].content);
    assert.ok(a.startsWith('CHARACTERS\n'));
    // the plan (progress %) changed between the passes, and it comes after the stable blocks
    assert.ok(a.indexOf('PLAYER WISHES') < a.indexOf('PLAN\n'));
    assert.ok(common(a, b) > a.indexOf('PLAN\n'), 'everything before the plan is the same in both passes');
    assert.ok(a.indexOf('RECENT STORY') < a.indexOf('TASK'));
});

test('the Scout keeps its fixed rules in the system prompt, not after the story', async () => {
    scheduleScout(0);
    await new Promise(r => setTimeout(r, 50));
    const scout = sent.filter(m => m[0].content.includes('continuity scout'));
    assert.ok(scout.length >= 1);
    const [sys, user] = scout[scout.length - 1];
    assert.ok(sys.content.includes('WHAT COUNTS AS A LOOSE THREAD'));
    assert.ok(!user.content.includes('WHAT COUNTS AS A LOOSE THREAD'));
});

test('Scout and Architect send separate thinking efforts on the same Connection Profile', () => {
    const archCall = overrides.find(o => o.role === 'architect');
    const scoutCall = overrides.find(o => o.role === 'scout');
    assert.deepEqual(archCall?.override, { include_reasoning: true, reasoning_effort: 'max' });
    assert.deepEqual(scoutCall?.override, { include_reasoning: true, reasoning_effort: 'high' });
});
