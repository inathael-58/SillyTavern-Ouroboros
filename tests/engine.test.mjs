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

test('architectDue wakes immediately on a fresh secret reveal, halves cadence in climax, and respects slow-burn shift', async () => {
    const { architectDue } = await import('../engine.js');
    const s = { every: 8 };
    const mkChat = n => Array.from({ length: n }, (_, i) => ({ name: i % 2 ? 'User' : 'Bot', is_user: i % 2 === 1, mes: `m${i}`, swipe_id: 0 }));

    // Fresh secret reveal triggers 'reveal' on the next bot reply
    const stRev = newState({ size: 'medium' });
    stRev.startedAt = 0;
    stRev.lastArchitectAt = 80;
    stRev.lastPhase = 'crisis/crisis';
    stRev.tensions = [{ id: 'T1', sides: ['A', 'B'], why: 'w', status: 'open', heat: 3, shifts: [] }];
    stRev.fates = [{ id: 'A', layer: 'main', status: 'locked', truth: 't', score: 80 }];
    stRev.secrets = [{ id: 'K1', layer: 'main', stage: 'crisis', text: 'sec', revealed: { msgId: 82, swipeId: 0 } }];
    assert.equal(architectDue(stRev, mkChat(85), s), 'reveal');

    // Climax halves cadence from 8 to 4 bot replies
    const stCli = newState({ size: 'medium' });
    stCli.startedAt = 0;
    stCli.lastArchitectAt = 112;
    stCli.lastPhase = 'climax/climax';
    stCli.tensions = [{ id: 'T1', sides: ['A', 'B'], why: 'w', status: 'open', heat: 4, shifts: [] }];
    stCli.fates = [{ id: 'A', layer: 'main', status: 'locked', truth: 't', score: 80 }];
    stCli.secrets = [{ id: 'K1', layer: 'main', stage: 'climax', text: 'sec', revealed: null }];
    // 112 -> 121 has 4 bot messages (114, 116, 118, 120): due at 4 in climax (would wait for 8 in rising)
    assert.equal(architectDue(stCli, mkChat(121), s), 'cadence');
    assert.equal(architectDue(stCli, mkChat(119), s), null);

    // Slow-burn shift delays 'lock' in architectDue just like lockIfDue
    const stSlow = newState({ size: 'medium' });
    stSlow.startedAt = 0;
    stSlow.shift = 0.2;
    stSlow.lastArchitectAt = 92;
    stSlow.lastPhase = 'rising/rising';
    stSlow.tensions = [{ id: 'T1', sides: ['A', 'B'], why: 'w', status: 'open', heat: 2, shifts: [] }];
    stSlow.fates = [
        { id: 'A', layer: 'main', status: 'alive', truth: 'a', score: 70 },
        { id: 'B', layer: 'main', status: 'alive', truth: 'b', score: 65 },
    ];
    assert.equal(architectDue(stSlow, mkChat(95), s), null, '63% raw - 20% slow shift = 43% < 60% lock point');
});

test('Scout prompt includes seed open questions, active beat watch, and latest exchange; Architect sees red herrings', async () => {
    st.seeds.push({ id: 's99', text: 'รอยเท้านอกหน้าต่าง', question: 'ใครมายืนดูตอนดึก', kind: 'question', msgId: 2, swipeId: 0, phase: 'setup', fates: ['Z'], herring: true, status: 'open' });
    st.beat = 'ให้มีเสียงเคาะประตูตอนดึก';
    st.beatDone = null;
    say(16, true);
    say(17, false);
    scheduleScout(0);
    await new Promise(r => setTimeout(r, 50));
    const scoutUser = sent.filter(m => m[0].content.includes('continuity scout')).at(-1)[1].content;
    assert.match(scoutUser, /\[?.*ใครมายืนดูตอนดึก\]/);
    assert.match(scoutUser, /CURRENT BEAT TO WATCH:\nให้มีเสียงเคาะประตูตอนดึก/);
    assert.match(scoutUser, /the latest exchange \(messages #16–#17\)/);

    await weaveNow('manual');
    const archUser = sent.filter(m => !m[0].content.includes('continuity scout')).at(-1)[1].content;
    assert.match(archUser, /red herring \(its fate was pruned\)/);
});
