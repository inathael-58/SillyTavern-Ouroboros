/*
 * Ouroboros — pure logic (no DOM, no SillyTavern). Tested with `npm test`.
 *
 * State lives in chat_metadata.ouroboros (see docs/SPEC.md). Everything here takes the
 * state and the chat array and returns values or mutates the state in place; the caller saves.
 */

export const STATE_VERSION = 1;

// ---------------------------------------------------------------- plan sizes

/**
 * target: visible messages for the whole story (epic: per arc)
 * fates: how many fates live at once per layer
 * lockMain / lockArc: progress (0–1) at which a layer locks (epic main: on finale)
 * arcs: number of arcs (0 = single act, Infinity = open-ended)
 * every: default Architect cadence, in bot messages
 */
export const SIZES = Object.freeze({
    short: { label: 'สั้น', target: 60, fates: { main: 2 }, lockMain: 0.5, arcs: 0, every: 6, range: '40–80 ข้อความ' },
    medium: { label: 'กลาง', target: 150, fates: { main: 3 }, lockMain: 0.6, arcs: 0, every: 8, range: '100–200 ข้อความ' },
    long: { label: 'ยาว', target: 380, fates: { main: 3, arc: 2 }, lockMain: 0.7, lockArc: 0.6, arcs: 3, every: 10, range: '250–500 ข้อความ' },
    epic: { label: 'มหากาพย์', target: 150, fates: { main: 3, arc: 2 }, lockMain: 0.5, lockArc: 0.6, arcs: Infinity, every: 12, range: '500+ ไม่จำกัด' },
});
export const SIZE_IDS = Object.keys(SIZES);
export const sizeOf = id => SIZES[id] ?? SIZES.medium;

/** Fates may still be born until this much of the layer has passed (or when none are alive). */
export const SPAWN_UNTIL = 0.45;

// ---------------------------------------------------------------- phases

export const PHASES = Object.freeze([
    { id: 'setup', label: 'ปูเรื่อง', from: 0, guide: 'Setup: establish the world, the characters and small mysteries. Plant details; explain nothing; resolve nothing important.' },
    { id: 'rising', label: 'ไต่ระดับ', from: 0.15, guide: 'Rising action: raise the pressure, add complications, deepen the mysteries. No big reveals yet, and do not resolve the central conflict: let problems linger and cost something.' },
    { id: 'midpoint', label: 'จุดเปลี่ยน', from: 0.45, guide: 'Midpoint: a turn that changes how things look. A partial revelation is fine; the central conflict stays open.' },
    { id: 'crisis', label: 'วิกฤต', from: 0.55, guide: 'Crisis: stakes peak and things go wrong. Pull the threads tighter toward the truth. No rescue, no easy fix yet.' },
    { id: 'climax', label: 'ไคลแมกซ์', from: 0.75, guide: 'Climax: the confrontation. Pay off the planted threads; the truth comes out.' },
    { id: 'resolution', label: 'คลี่คลาย', from: 0.9, guide: 'Resolution: the aftermath. Close the remaining threads and echo the beginning.' },
]);
export const PHASE_IDS = PHASES.map(p => p.id);
export const phaseInfo = id => PHASES.find(p => p.id === id) ?? PHASES[0];
export const phaseIndex = id => Math.max(0, PHASE_IDS.indexOf(id));

export const SHIFT_FAST_MIN = -0.1;
export const SHIFT_SLOW_MAX = 0.25;

/** Phase for a progress value (0–1+), with the Architect's pacing shift (−0.1…0.25). */
export function phaseAt(progress, shift = 0) {
    const p = Math.max(0, Number(progress) || 0) - clamp(Number(shift) || 0, SHIFT_FAST_MIN, SHIFT_SLOW_MAX);
    let cur = PHASES[0];
    for (const ph of PHASES) if (p >= ph.from) cur = ph;
    return cur.id;
}

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// ---------------------------------------------------------------- tropes and moods

export const TROPES = Object.freeze({
    'ปริศนา': ['ห้องปิดตาย', 'ตัวตนที่ซ่อนไว้', 'พยานที่โกหก', 'จดหมายจากคนตาย', 'คนร้ายอยู่ใกล้ตัว', 'ความจำที่หายไป'],
    'ความสัมพันธ์': ['ศัตรูกลายเป็นคนรัก', 'แต่งงานตามสัญญา', 'รักต้องห้าม', 'เพื่อนสมัยเด็กกลับมา', 'ความลับระหว่างพี่น้อง', 'ความเข้าใจผิดครั้งใหญ่'],
    'การเดินทาง': ['ผู้ถูกเลือกที่ไม่อยากถูกเลือก', 'แผนที่ที่ไม่ครบ', 'เพื่อนร่วมทางมีวาระซ่อนเร้น', 'กลับบ้านที่ไม่เหมือนเดิม', 'การแข่งขันกับเวลา'],
    'ดาร์ก': ['การทรยศจากคนใกล้ตัว', 'ราคาของพลัง', 'ผู้ช่วยคือคนบงการ', 'ไม่มีใครบริสุทธิ์', 'ชัยชนะที่ต้องเสียบางอย่าง'],
    'แฟนตาซี': ['คำสาปที่มีราคา', 'วนลูปเวลา', 'คำทำนายที่ตีความผิด', 'เทพที่ถูกลืม', 'สายเลือดที่ถูกซ่อน'],
});
export const TROPE_CATEGORIES = Object.keys(TROPES);
export const MOODS = Object.freeze(['มืด', 'มีหวัง', 'โศก', 'อบอุ่น', 'หักมุมแรง', 'ลึกลับ', 'โรแมนติก', 'ตลก', 'เซ็กซี่']);

// ---------------------------------------------------------------- intensity and tones (guards against a model's habits)

/**
 * How hard the story may hit. Fiction framing only: it sets genre expectations, it never asks a model to
 * drop its own safety rules.
 * tones: the tones new fates are asked to take, in order (code assigns them, so the fates really differ).
 */
export const INTENSITY = Object.freeze({
    soft: {
        label: 'นุ่มนวล', hint: 'อบอุ่น ความขัดแย้งคลี่คลายด้วยความเข้าใจได้',
        architect: 'Gentle story: real problems with warm stakes. Conflicts may resolve through understanding, but each fate still needs a genuine secret and a turn the player will not see coming.',
        writer: '',
        tones: ['bright', 'bittersweet', 'bright'],
    },
    real: {
        label: 'สมจริง', hint: 'ชัยชนะมีราคา ไม่จบด้วย "เข้าใจผิดกัน"',
        architect: 'Real stakes. No fate may hinge on "it was all a misunderstanding" or "everyone was good all along". Victories cost something; antagonists act on real motives and do not redeem easily; mistakes have consequences that stay.',
        writer: 'Problems linger and cost something; do not soften consequences or let a conflict dissolve on its own.',
        tones: ['bittersweet', 'dark', 'bright'],
    },
    dark: {
        label: 'มืดหม่น', hint: 'มีการสูญเสียจริง คนร้ายร้ายจริง',
        architect: 'Grim story. At least one fate ends with a real, lasting loss. Villains can be truly villainous, betrayals land, and hope, where there is any, is paid for. No rescue at the last second unless it costs dearly.',
        writer: 'Do not rescue characters from consequences; losses stick and betrayals hurt.',
        tones: ['dark', 'bittersweet', 'dark'],
    },
});
export const INTENSITY_IDS = Object.keys(INTENSITY);
export const intensityOf = id => INTENSITY[id] ?? INTENSITY.real;
export const TONES = Object.freeze({ bright: 'สดใส', bittersweet: 'ขมหวาน', dark: 'มืด' });
export const normTone = t => (TONES[String(t ?? '').toLowerCase()] ? String(t).toLowerCase() : '');

/** How well each wished mood suits each tone of ending (-1 … 1). Moods missing here (twists, mystery) favour no tone. */
const MOOD_TONES = Object.freeze({
    'มืด': { dark: 1, bittersweet: 0.5, bright: -1 },
    'มีหวัง': { bright: 1, bittersweet: 0.5, dark: -1 },
    'โศก': { bittersweet: 1, dark: 0.5, bright: -0.5 },
    'อบอุ่น': { bright: 1, bittersweet: 0.3, dark: -1 },
    'โรแมนติก': { bright: 0.7, bittersweet: 0.7, dark: -0.5 },
    'ตลก': { bright: 1, bittersweet: 0, dark: -1 },
});
const MOOD_WEIGHT = 15;

/** Points (-15 … 15) the player's wished moods add to a fate of this tone. */
export function moodBonus(moods, tone) {
    const fits = (moods ?? []).map(m => MOOD_TONES[m]).filter(Boolean).map(t => t[tone] ?? 0);
    if (!tone || !fits.length) return 0;
    return Math.round(MOOD_WEIGHT * fits.reduce((a, b) => a + b, 0) / fits.length);
}

/** The tones the wished moods favour, best first (empty when the moods favour none). */
export function moodTones(moods) {
    const tones = ['bright', 'bittersweet', 'dark'].map(t => [t, moodBonus(moods, t)]);
    if (tones.every(([, b]) => b === 0)) return [];
    return tones.sort((a, b) => b[1] - a[1]).map(([t]) => t);
}

/**
 * What each wished mood asks of the story, for the writer (every scene) and the Architect (beats, tensions, fates).
 * The moods are the genre the player wants to read; the phase only says where the story is heading.
 */
const MOOD_GUIDE = Object.freeze({
    'มืด': { name: 'dark', writer: 'dread and moral weight; relief is rare and costly', architect: 'heavy themes, hard choices, threats that feel real' },
    'มีหวัง': { name: 'hopeful', writer: 'small kindnesses and reasons to keep going, even in bad moments', architect: 'problems that can be overcome by effort and each other, wins that feel earned' },
    'โศก': { name: 'sorrowful', writer: 'loss, longing and the ache of things that cannot be undone', architect: 'stakes about people and what they lose, goodbyes, regrets' },
    'อบอุ่น': { name: 'warm', writer: 'comfort, care and everyday closeness between characters', architect: 'stakes about belonging and the people who matter, conflicts between people who care about each other' },
    'หักมุมแรง': { name: 'big twists', writer: 'plant details that will look different later; let people not be what they seem', architect: 'twists that overturn what the player believed, rooted in planted seeds' },
    'ลึกลับ': { name: 'mysterious', writer: 'unanswered questions, odd details and atmosphere; let the reader wonder', architect: 'a puzzle the player can work out from clues' },
    'โรแมนติก': { name: 'romance', writer: 'attraction, tension between hearts, small intimate moments, longing glances and banter', architect: 'conflicts between hearts: rivals, misread feelings, closeness and what stands in its way (never deciding whom the player loves)' },
    // fiction framing only: it steers the genre, never past the model's or the preset's own limits on explicitness
    'เซ็กซี่': { name: 'sexy', writer: 'physical chemistry and desire between adult characters: lingering touches, closeness that is a little too close, charged teasing, heat that builds slowly; when a scene turns tense, let attraction run under it. Other characters may flirt and make a move; how the player\'s character answers is the player\'s. Keep to the level of explicitness the rest of your instructions allow', architect: 'tensions of desire between adult characters: attraction against what stands in its way, jealousy, forbidden pulls, and beats that bring people close; other characters may make the first move, but never decide what the player\'s character wants or does' },
    'ตลก': { name: 'comedy', writer: 'humour in every scene: witty banter, comic mishaps, characters\' quirks; even tense moments can land a laugh', architect: 'comic conflicts: rivalries, schemes, embarrassments and absurd stakes that sting but can be laughed at' },
});

/** Most moods that still each get a clear voice in the writer's note. */
export const MOOD_SWEET_SPOT = 3;
/** Pairs of moods that pull against each other, with what the model tends to do with them. */
const MOOD_CLASHES = Object.freeze([
    [['ตลก', 'โศก'], 'โมเดลมักเลือกฝั่งเดียว'],
    [['มืด', 'อบอุ่น'], 'โมเดลมักเลือกฝั่งเดียว'],
    [['มืด', 'มีหวัง'], 'ได้ แต่จะออกมาเป็นขมหวาน ไม่ใช่ทั้งสองแบบเต็ม ๆ'],
]);

/**
 * Gentle warnings for the mood chips: too many moods, or two that pull against each other.
 * Advice only: every combination is still allowed.
 * @returns {string[]}
 */
export function moodAdvice(moods) {
    const on = (moods ?? []).filter(m => MOODS.includes(m));
    const out = [];
    if (on.length > MOOD_SWEET_SPOT) out.push(`เลือกไว้ ${on.length} อัน ยิ่งเยอะคำสั่งยิ่งเจือจาง และอารมณ์ที่ขัดกันจะหักล้างกันตอนเลือกตอนจบ`);
    for (const [[a, b], what] of MOOD_CLASHES) if (on.includes(a) && on.includes(b)) out.push(`${a} กับ ${b} ดึงกันคนละทาง: ${what}`);
    return out;
}

/**
 * The wished moods for one reader: 'writer' (the story writer, every turn) or 'architect'.
 * Empty when no mood is wished.
 */
export function moodLine(moods, who = 'writer') {
    const g = (moods ?? []).map(m => MOOD_GUIDE[m]).filter(Boolean);
    if (!g.length) return '';
    const names = g.map(x => x.name).join(' + ');
    if (who === 'architect') return `Wished moods: ${names}. They are the genre the player wants to read: beats, tensions, hooks, twists and fates must all fit them, not only the ending. ${g.map(x => `${x.name}: ${x.architect}`).join('; ')}. Heavy material from the card or lore (war, politics, crime) is the setting, not the mood: tell it through the wished moods (in a comedy, a court's intrigue becomes a farce or a sharp-witted rivalry; in a romance, it is what stands between two people).`;
    return `Moods the player wants (${names}): they set the flavour of every scene; the phase only sets where the story is heading. ${g.map(x => `${x.name[0].toUpperCase()}${x.name.slice(1)}: ${x.writer}.`).join(' ')} When the phase calls for pressure or things going wrong, deliver it in these moods rather than turning into a drama nobody asked for.`;
}

/** A fate's rank for choosing the truth: the Architect's score plus the fit with the wished moods. */
export const fateRank = (st, f) => (Number(f?.score) || 0) + moodBonus(st?.moods, f?.tone);

/**
 * Tones to ask for when the Architect adds `room` fates to a layer: the intensity's list, skipping tones
 * the living fates of that layer already cover, so a respawn fills the gap.
 */
export function tonesFor(st, layer, room) {
    if (room <= 0) return [];
    const order = toneOrder(st);
    const have = alive(st, layer).map(f => f.tone).filter(Boolean);
    const out = [];
    for (const t of [...order, ...order]) {
        if (out.length >= room) break;
        const left = have.indexOf(t);
        if (left >= 0) { have.splice(left, 1); continue; }
        out.push(t);
    }
    while (out.length < room) out.push(order[out.length % order.length]);
    return out;
}

/**
 * The tones new fates take, in order: the intensity's list, except that a dark ending the wished moods
 * clearly dislike (comedy, hope, warmth) gives its place to the lighter tone they like best.
 * Moods only take darkness away, never add it: the intensity decides how dark the story may get,
 * and a grim story ("มืดหม่น") keeps its dark fates.
 */
export function toneOrder(st) {
    const base = intensityOf(st.intensity).tones;
    if (st.intensity === 'dark') return base;
    const lighter = moodTones(st.moods).find(t => t !== 'dark');
    if (!lighter) return base;
    return base.map(t => (t === 'dark' && moodBonus(st.moods, t) <= -8 ? lighter : t));
}

/** New fates of one layer that all came back with the same tone (when 2+ were asked for different tones). */
export function sameToneBirth(fates, asked) {
    const tones = (fates ?? []).map(f => normTone(f?.tone));
    if (tones.length < 2 || tones.some(t => !t)) return false;
    if (new Set(asked).size < 2) return false;
    return new Set(tones).size === 1;
}

// ---------------------------------------------------------------- story shapes (v0.6)

/**
 * What kind of bot this is. Each shape changes how the Architect works:
 * story   one central mystery (the original behaviour)
 * sandbox open world: no main story at first, local acts where the player goes, a main story that
 *         emerges once threads from different acts connect; hooks instead of a directed beat
 * cast    big cast / fandom: fates centre on characters on stage, canon or AU, character threads
 * harem   several love interests: a thread per character, never picks a partner for the player
 */
export const SHAPES = Object.freeze({
    story: { label: 'เรื่องเดียวจบ', hint: 'มีปมกลาง วางชะตาแล้วล็อก', threads: false },
    sandbox: { label: 'โลกเปิด', hint: 'เดินเที่ยว เรื่องย่อยตามที่ไป เรื่องใหญ่โผล่เองทีหลัง', threads: false },
    cast: { label: 'ตัวละครเยอะ', hint: 'แฟนด้อม ชะตาวนรอบตัวที่ออกฉาก', threads: true },
    harem: { label: 'ฮาเร็ม', hint: 'หลายเส้นความสัมพันธ์ ทุกคนมีเรื่องของตัวเอง', threads: true },
});
export const SHAPE_IDS = Object.keys(SHAPES);
export const shapeOf = id => SHAPES[id] ?? SHAPES.story;
export const CANON = Object.freeze({ canon: 'ตามแคนนอน', au: 'AU ได้' });

/** Open world: the main story may only be born once an act has finished (or it already exists). */
export function mainGateOpen(st) {
    if (st.shape !== 'sandbox') return true;
    return st.arc.index >= 2 || alive(st, 'main').length > 0 || !!lockedFate(st, 'main');
}

export const PROTECT_RULES = Object.freeze({ villain: 'ห้ามเป็นคนร้าย', death: 'ห้ามตาย', betray: 'ห้ามทรยศ' });
const HARM_FOR_RULE = { villain: 'villain', death: 'dies', betray: 'betrays' };

/** Protected characters: [{name, villain, death, betray}] with every rule on by default. */
export function normProtected(list) {
    return (Array.isArray(list) ? list : [])
        .map(p => ({ name: str(p?.name, 60), villain: p?.villain !== false, death: p?.death !== false, betray: p?.betray !== false }))
        .filter(p => p.name);
}

/** Does a fate break a protection? Uses the "harm" roles the Architect lists ({name, role}). */
export function breaksProtection(fate, protectedList) {
    const harms = Array.isArray(fate?.harm) ? fate.harm : [];
    for (const p of normProtected(protectedList)) {
        for (const [rule, role] of Object.entries(HARM_FOR_RULE)) {
            if (!p[rule]) continue;
            if (harms.some(h => String(h?.role ?? '').toLowerCase() === role && sameNameLoose(h?.name, p.name))) return `${p.name}: ${PROTECT_RULES[rule]}`;
        }
    }
    return '';
}
function sameNameLoose(a, b) {
    const x = String(a ?? '').trim().toLowerCase();
    const y = String(b ?? '').trim().toLowerCase();
    return !!x && !!y && (x === y || x.includes(y) || y.includes(x));
}

/**
 * Character threads (cast and harem): one small storyline per important character.
 * { name, want, secret, next, status: 'open'|'resolved', peek }
 */
export function mergeThreads(st, list) {
    const cur = Array.isArray(st.threads) ? st.threads : [];
    for (const raw of Array.isArray(list) ? list : []) {
        const name = str(raw?.name, 60);
        if (!name) continue;
        let t = cur.find(x => sameNameLoose(x.name, name));
        if (!t) {
            if (cur.filter(x => x.status !== 'resolved').length >= 6) continue;
            t = { name, want: '', secret: '', next: '', status: 'open', peek: 0 };
            cur.push(t);
        }
        if (raw.want) t.want = str(raw.want, 200);
        if (raw.secret && !t.secret) t.secret = str(raw.secret, 300); // a thread's secret, once set, stays
        if (raw.next !== undefined) t.next = str(raw.next, 200);
        if (raw.status === 'resolved') t.status = 'resolved';
    }
    st.threads = cur;
    return cur;
}

/** Names seen in the recent chat: message authors, plus lore titles mentioned in the text. */
export function onStageNames(chat, loreTitles = [], lookback = 20) {
    const names = new Set();
    const recent = (chat ?? []).slice(-lookback).filter(m => m && !m.is_system);
    for (const m of recent) if (m.name && !m.is_user) names.add(String(m.name));
    const text = recent.slice(-8).map(m => cleanMessage(m.mes)).join('\n').toLowerCase();
    for (const t of loreTitles) {
        const k = String(t ?? '').trim();
        if (k.length >= 2 && text.includes(k.toLowerCase())) names.add(k);
    }
    return [...names];
}

/** A model answer that is a refusal rather than the JSON we asked for. */
export function looksLikeRefusal(text) {
    const t = String(text ?? '').trim();
    if (!t) return false;
    if (/\{[\s\S]*\}/.test(t)) return false; // it answered with JSON after all
    return /\b(I can(?:not|'t|’t)|I(?:'m| am) (?:not able|unable)|I won(?:'t|’t)|cannot (?:help|assist|comply|continue)|can(?:'t|’t) (?:help|assist|comply|continue) with|against (?:my|the) (?:guidelines|policies|policy)|content polic(?:y|ies)|I'm sorry, but|I apologize, but)\b|ขออภัย[^\n]{0,40}(?:ไม่สามารถ|ไม่อาจ)|ไม่สามารถ(?:ช่วย|ดำเนินการ|เขียน)[^\n]{0,20}(?:ได้|นี้)/i.test(t);
}

/**
 * Which API a background job is calling right now, as a short suffix: " · ผ่าน DeepSeek (สำรอง) · ครั้งที่ 2".
 * @param {{label:string, backup?:boolean, attempt?:number}|null} api
 */
export function apiNote(api) {
    if (!api?.label) return '';
    return ` · ผ่าน ${api.label}${api.backup ? ' (สำรอง)' : ''}${api.attempt > 1 ? ` · ครั้งที่ ${api.attempt}` : ''}`;
}

/** A failed job's message, naming the API it was on when the message itself does not already. */
export function errorWithApi(err) {
    const msg = String(err?.msg ?? '');
    const label = err?.api?.label;
    return label && !msg.includes(label) ? `(ผ่าน ${label}${err.api.backup ? ' สำรอง' : ''}) ${msg}` : msg;
}

const approxTokens = chars => (chars > 0 ? Math.max(1, Math.round(chars / 3)) : 0);
const fmtInt = n => Math.round(Number(n) || 0).toLocaleString('en-US');

/**
 * Measure reasoning vs answer character counts without ever returning any text (spoiler-safe).
 * Counts both a separate reasoning field and inline <think>/<thinking>/<reasoning> blocks.
 */
export function splitReasoningLen(text, reasoning = '') {
    const sep = String(reasoning ?? '').trim().length;
    let t = String(text ?? '').trim();
    let inline = 0;
    t = t.replace(/<(think|thinking|reasoning)>([\s\S]*?)<\/\1>/gi, (_, _tag, inner) => {
        inline += inner.trim().length;
        return '';
    }).trim();
    const close = t.search(/<\/(think|thinking|reasoning)>/i);
    if (close >= 0) {
        inline += t.slice(0, close).trim().length;
        t = t.slice(t.indexOf('>', close) + 1).trim();
    }
    return { reasoningChars: sep + inline, answerChars: t.length, inlineReasoning: inline > 0 };
}

/** Per-role thinking / reasoning effort choices for the settings dropdowns. */
export const REASONING_EFFORTS = [
    { id: '', label: 'ตามพรีเซ็ต' },
    { id: 'off', label: 'ปิดการคิด' },
    { id: 'auto', label: 'อัตโนมัติ (auto)' },
    { id: 'min', label: 'ต่ำสุด (min)' },
    { id: 'low', label: 'ต่ำ (low)' },
    { id: 'medium', label: 'กลาง (medium)' },
    { id: 'high', label: 'สูง (high)' },
    { id: 'max', label: 'สูงสุด (max)' },
];
const EFFORT_IDS = new Set(REASONING_EFFORTS.map(e => e.id));
export function normEffort(v) {
    const e = String(v ?? '').trim().toLowerCase();
    return EFFORT_IDS.has(e) ? e : '';
}

const STRING_EFFORT_SOURCES = new Set(['xai', 'aimlapi', 'pollinations', 'perplexity', 'cometapi', 'electronhub', 'chutes']);

/**
 * Build the Chat Completion payload override for a per-role thinking effort setting.
 * Returns null when the role follows its preset/API default ('').
 * Uses null (never undefined) to clear reasoning_effort so ChatCompletionService.createRequestData
 * keeps the key and overrides any preset value before sending to ST / TauriTavern.
 * @param {string} effort
 * @param {{source?:string, model?:string}} [meta]
 * @returns {{include_reasoning:boolean, reasoning_effort:string|null}|null}
 */
export function reasoningOverride(effort, { source = '', model = '' } = {}) {
    const e = normEffort(effort);
    if (!e) return null;
    if (e === 'off') return { include_reasoning: false, reasoning_effort: null };

    const src = String(source ?? '').trim().toLowerCase();
    const mod = String(model ?? '').trim().toLowerCase();

    const mapOpenAI = () => {
        if (e === 'auto') return null;
        if (e === 'min') {
            if (/^gpt-5\.(4|5|6)/.test(mod)) return 'none';
            if (/^gpt-5/.test(mod)) return 'min';
            return 'low';
        }
        if (e === 'max') {
            if (/^gpt-6-astra/.test(mod)) return 'max';
            if (/^gpt-5\.6/.test(mod)) return 'xhigh';
            return 'high';
        }
        return e;
    };

    let mapped;
    if (src === 'deepseek') {
        // Both ST and TauriTavern DeepSeek backends accept low / high / max (and omit on auto);
        // ST also requires include_reasoning: true or it sends thinking: disabled and drops reasoning_effort.
        mapped = e === 'auto' ? null : (e === 'min' || e === 'low') ? 'low' : e === 'max' ? 'max' : 'high';
    } else if (src === 'fireworks' || src === 'openrouter') {
        mapped = e === 'auto' ? null : e === 'min' ? 'low' : e;
    } else if (src === 'openai' || src === 'azure_openai') {
        mapped = mapOpenAI();
    } else if (src === 'custom') {
        if (e === 'auto') mapped = null;
        else if (/^koboldcpp\//.test(mod)) mapped = e === 'min' ? 'minimal' : e === 'max' ? 'xhigh' : e;
        else if (/^(gpt-5|gpt-6|o[134])/.test(mod)) mapped = mapOpenAI();
        else mapped = e === 'min' ? 'low' : e;
    } else if (STRING_EFFORT_SOURCES.has(src)) {
        mapped = e === 'auto' ? null : e === 'min' ? 'low' : e === 'max' ? 'high' : e;
    } else {
        // Claude, Google (makersuite/vertexai), NanoGPT, Z.AI, MiniMax, Moonshot, or unknown: backend translates.
        mapped = e;
    }

    return { include_reasoning: true, reasoning_effort: mapped };
}

/** One-line Thai summary of the latest successful call (numbers only, no content). */
export function formatCallStat(last, roleName) {
    if (!last || typeof last !== 'object') return '';
    const sec = ((Number(last.ms) || 0) / 1000).toFixed(1);
    const eff = normEffort(last.effort);
    const viaParts = [];
    if (last.label) viaParts.push(`${last.label}${last.backup ? ' สำรอง' : ''}`);
    if (eff) viaParts.push(eff);
    const via = viaParts.length ? ` (${viaParts.join(' · ')})` : '';
    const rChars = Number(last.reasoningChars) || 0;
    const oChars = Number(last.outChars) || 0;
    const reason = rChars > 0
        ? `คิด ≈${fmtInt(approxTokens(rChars))} token`
        : last.reasoningSeen
            ? 'ไม่คิด'
            : 'API หลักไม่ส่งขนาดส่วนคิด';
    return `${roleName}ล่าสุด${via}: ${sec} วิ · ${reason} · ตอบ ≈${fmtInt(approxTokens(oChars))} token`;
}

/** Compact spoiler-free metrics for diagnostics logs (/ouro-debug). */
export function formatCallDiag(call) {
    if (!call || typeof call !== 'object') return '';
    const sec = ((Number(call.ms) || 0) / 1000).toFixed(1);
    const eff = normEffort(call.effort);
    const rChars = Number(call.reasoningChars) || 0;
    const oChars = Number(call.outChars) || 0;
    const reason = rChars > 0
        ? `reason ${rChars}c (~${approxTokens(rChars)}t)`
        : call.reasoningSeen
            ? 'reason none'
            : 'reason hidden (main API)';
    return `${sec}s${eff ? ` · effort ${eff}` : ''} · ${reason} · out ${oChars}c (~${approxTokens(oChars)}t)`;
}

/**
 * Turn an error from a model call into one line a user can act on.
 * SillyTavern's Connection Manager wraps every failure as "API request failed" and keeps the real reason
 * in `cause`, so walk the chain and show the innermost message, with a hint for the common ones.
 */
export function apiErrorText(e) {
    const msgs = [];
    for (let x = e, n = 0; x && n < 6; x = x.cause, n++) {
        const m = typeof x === 'string' ? x : x?.message ?? (x?.error?.message || '');
        if (m && !msgs.includes(String(m))) msgs.push(String(m));
    }
    if (!msgs.length) return String(e ?? 'ไม่ทราบสาเหตุ');
    const top = msgs[0];
    const inner = msgs.length > 1 ? msgs[msgs.length - 1] : '';
    const detail = inner || top;
    const hints = [
        [/^Response not OK$/i, 'เซิร์ฟเวอร์ ST ส่ง error กลับมาโดยไม่มีรายละเอียด มักเป็นเพราะ API key ของ profile นี้หาไม่เจอ: เปิด profile นี้ เลือก key ในช่อง API Key แล้วกดบันทึก profile (ไอคอนแผ่นดิสก์) อีกครั้ง'],
        [/authentication|invalid api key|incorrect api key|unauthori[sz]ed|\b401\b/i, 'API key ไม่ถูกต้อง: เลือก key ใหม่ใน profile แล้วบันทึก profile'],
        [/insufficient balance|insufficient_quota|\b402\b|billing|credit/i, 'เครดิตในบัญชี API หมด'],
        [/rate.?limit|too many requests|\b429\b/i, 'ส่งถี่เกินไป รอสักครู่แล้วลองใหม่'],
        [/overload|\b503\b|server busy/i, 'เซิร์ฟเวอร์ผู้ให้บริการไม่ว่าง ลองใหม่อีกครั้ง'],
        [/reasoning.?effort|thinking.?level|unsupported.*effort/i, 'โมเดลหรือค่ายนี้ไม่รับระดับการคิดที่เลือก ลองเปลี่ยน "ระดับการคิด" เป็น "ตามพรีเซ็ต" หรือระดับอื่น'],
        [/max_tokens|maximum context|context length|too long/i, 'ข้อความยาวเกินหรือ "คำตอบสูงสุด" เกินที่โมเดลรับได้ ลองลด "เนื้อเรื่องที่ส่งให้ผู้ทอชะตา" หรือ "คำตอบสูงสุด" ในหน้าตั้งค่า'],
        [/ไม่ตอบภายใน \d+ วินาที/, 'โมเดลที่คิดก่อนตอบ เช่น DeepSeek v4 pro อาจคิดนานหลายนาทีเมื่อแชทยาว: เพิ่ม "รอคำตอบนานสุด" ในหน้าตั้งค่า > ขั้นสูง หรือใช้โมเดลที่เร็วกว่าเป็นผู้ทอชะตา/สำรอง · ระหว่างรออย่าสลับแอปหรือล็อกจอนาน'],
        [/ตอบไม่เป็น JSON/, 'โมเดลตอบเป็นข้อความธรรมดาแทน JSON: กด "ลองใหม่" ได้เลย ถ้าเป็นซ้ำ ดู preset ของ profile นี้ว่ามีคำสั่งให้เขียนเป็นนิยายเสมอหรือไม่ หรือใช้โมเดลอื่นเป็นผู้ทอชะตา/สำรอง'],
        [/failed to fetch|networkerror|load failed/i, 'ต่อเซิร์ฟเวอร์ ST ไม่ได้ (เน็ตหลุดหรือ ST ปิดอยู่)'],
    ];
    const hint = hints.find(([re]) => re.test(detail))?.[1];
    const base = inner ? `${top}: ${inner}` : top;
    return hint ? `${base} (${hint})` : base;
}

/** Pick n secret tropes from the chosen categories (rand injectable for tests). */
export function pickSecretTropes(categories, n = 2, rand = Math.random) {
    const pool = [];
    for (const c of categories ?? []) for (const t of TROPES[c] ?? []) pool.push({ cat: c, trope: t });
    const out = [];
    while (pool.length && out.length < n) out.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
    return out;
}

// ---------------------------------------------------------------- seeds

export const SEED_KINDS = Object.freeze({
    object: { label: 'ของ', icon: 'fa-key' },
    person: { label: 'คน', icon: 'fa-user' },
    secret: { label: 'ความลับ', icon: 'fa-eye-slash' },
    promise: { label: 'คำสัญญา', icon: 'fa-handshake' },
    question: { label: 'คำถาม', icon: 'fa-circle-question' },
    place: { label: 'สถานที่', icon: 'fa-location-dot' },
    wound: { label: 'ปมในใจ', icon: 'fa-heart-crack' },
});
export const normKind = k => (SEED_KINDS[k] ? k : 'question');

// ---------------------------------------------------------------- state

/**
 * @param {{size?:string, premise?:string, tropes?:string[], secretCats?:string[], moods?:string[], startedAt?:number, owner?:object}} o
 */
export function newState(o = {}, rand = Math.random) {
    const secretCats = (o.secretCats ?? []).filter(c => TROPES[c]);
    return {
        version: STATE_VERSION,
        owner: o.owner ?? {},
        size: o.shape === 'sandbox' ? 'epic' : SIZES[o.size] ? o.size : 'medium',
        premise: String(o.premise ?? '').trim(),
        tropes: [...new Set((o.tropes ?? []).map(t => String(t).trim()).filter(Boolean))],
        secretTropes: secretCats.length ? { categories: secretCats, picked: pickSecretTropes(secretCats, 2, rand), peek: 0 } : null,
        moods: (o.moods ?? []).filter(m => MOODS.includes(m)),
        intensity: INTENSITY[o.intensity] ? o.intensity : 'real',
        shape: SHAPES[o.shape] ? o.shape : 'story',
        canon: CANON[o.canon] ? o.canon : 'canon',
        protected: normProtected(o.protected),
        threads: [],
        tensions: [],
        quiet: 0,
        hooks: [],
        startedAt: Math.max(0, Number(o.startedAt) || 0),
        cycle: 1,
        past: [],
        arc: { index: 1, startedAt: Math.max(0, Number(o.startedAt) || 0), summaries: [] },
        seeds: [],
        fates: [],
        nextSeed: 1,
        beat: '',
        beatDone: null,
        holdBeat: false,
        focus: [],
        secrets: [],
        shift: 0,
        finale: false,
        ended: false,
        lastArchitectAt: -1,
        lastScoutAt: -1,
        cutPending: false,
        lockHold: {},
        history: [],
    };
}

/** Fill in fields a state from an older version may lack. Returns the same object. */
export function normalizeState(st) {
    if (!st || typeof st !== 'object') return null;
    const d = newState({ size: st.size, startedAt: st.startedAt });
    for (const [k, v] of Object.entries(d)) if (st[k] === undefined) st[k] = v;
    if (!Array.isArray(st.seeds)) st.seeds = [];
    if (!Array.isArray(st.fates)) st.fates = [];
    if (!st.arc || typeof st.arc !== 'object') st.arc = d.arc;
    if (!Array.isArray(st.arc.summaries)) st.arc.summaries = [];
    if (!Array.isArray(st.history)) st.history = [];
    if (!Array.isArray(st.past)) st.past = [];
    return st;
}

const visible = m => m && !m.is_system;

/** Visible messages with index >= from. */
export function countVisible(chat, from = 0) {
    let n = 0;
    for (let i = Math.max(0, from); i < (chat?.length ?? 0); i++) if (visible(chat[i])) n++;
    return n;
}
/** Visible bot messages with index > after. */
export function countBotSince(chat, after = -1) {
    let n = 0;
    for (let i = Math.max(0, after + 1); i < (chat?.length ?? 0); i++) if (visible(chat[i]) && !chat[i].is_user) n++;
    return n;
}

/**
 * Where the story stands.
 * @returns {{main:number, arc:number|null, mainPhase:string, arcPhase:string|null, phase:string, arcLen:number|null, done:boolean}}
 */
export function progressOf(st, chat) {
    const size = sizeOf(st.size);
    const count = countVisible(chat, st.startedAt) + (Number(st.offset) || 0);
    const floor = Number(st.progressFloor) || 0;
    if (!size.arcs) {
        const main = Math.max(count / size.target, floor);
        const ph = phaseAt(main, st.shift);
        return { main, arc: null, mainPhase: ph, arcPhase: null, phase: ph, arcLen: null, done: main >= 1 };
    }
    const arcLen = size.arcs === Infinity ? size.target : Math.round(size.target / size.arcs);
    let arc = Math.max((countVisible(chat, st.arc.startedAt) + (Number(st.arc.offset) || 0)) / arcLen, st.arcFloor || 0);
    let main;
    let mainPhase;
    if (size.arcs === Infinity) {
        if (st.finale) {
            main = Math.max(0.5 + arc / 2, floor); // the final arc carries the main story from its midpoint to the end
            mainPhase = phaseAt(main, st.shift);
        } else {
            main = Math.min(0.44, floor || (st.arc.index === 1 ? arc * 0.15 : 0.3));
            mainPhase = st.arc.index === 1 && arc < 1 ? 'setup' : 'rising';
        }
    } else {
        main = Math.max(count / size.target, floor);
        mainPhase = phaseAt(main, st.shift);
        if (st.arc.index >= size.arcs) arc = Math.max(arc, main >= 1 ? 1 : arc);
    }
    const arcPhase = phaseAt(arc, st.shift);
    const done = size.arcs === Infinity ? !!st.finale && arc >= 1 : main >= 1;
    return { main, arc, mainPhase, arcPhase, phase: arcPhase, arcLen, done };
}

/** Progress at which the given layer locks, or null if it waits for a button (epic main before finale). */
export function lockPoint(st, layer) {
    const size = sizeOf(st.size);
    if (layer === 'arc') return size.lockArc ?? null;
    if (size.arcs === Infinity) return st.finale ? 0.5 : null; // epic: main locks halfway through the final arc
    return size.lockMain;
}

/** Progress value used for a layer's lock and spawn decisions. */
export function layerProgress(st, prog, layer) {
    const size = sizeOf(st.size);
    if (layer === 'arc') return prog.arc ?? 0;
    if (size.arcs === Infinity) return st.finale ? prog.arc ?? 0 : 0;
    return prog.main;
}

export const layers = st => Object.keys(sizeOf(st.size).fates);
export const alive = (st, layer) => st.fates.filter(f => f.status === 'alive' && (!layer || f.layer === layer));
export const lockedFate = (st, layer) => st.fates.find(f => f.status === 'locked' && f.layer === layer) ?? null;

/** How many new fates the Architect may add to a layer right now. */
export function spawnRoom(st, prog, layer) {
    if (lockedFate(st, layer)) return 0;
    if (layer === 'main' && !mainGateOpen(st)) return 0;
    const want = sizeOf(st.size).fates[layer] ?? 0;
    const have = alive(st, layer).length;
    if (have >= want) return 0;
    if (have === 0 || st.cutPending) return want - have;
    return layerProgress(st, prog, layer) < SPAWN_UNTIL ? want - have : 0;
}

// ---------------------------------------------------------------- a weave follows the reply it read

/** What a weave (and the Scout before it) changes. The player's own settings (moods, protections, finale…) are not here. */
const WOVEN = ['fates', 'seeds', 'secrets', 'tensions', 'threads', 'hooks', 'beat', 'beatDone', 'focus', 'shift', 'cycle', 'past', 'arc', 'arcFloor', 'arcSummaryDraft',
    'history', 'lastArchitectAt', 'lastWeave', 'lastPhase', 'cutPending', 'lockHold', 'quiet', 'scanned', 'lastScoutAt', 'passes', 'leaks'];
const MAX_SWIPE_PLANS = 4;

/** A copy of the woven part of the plan. */
export function wovenSnapshot(st) {
    return structuredClone(Object.fromEntries(WOVEN.filter(k => st[k] !== undefined).map(k => [k, st[k]])));
}

/** Put a snapshot back, keeping what the player did meanwhile (seeds they added, pinned, edited or dropped; fates they peeked at). */
function restoreWoven(st, snap) {
    const was = { seeds: st.seeds ?? [], fates: st.fates ?? [] };
    for (const k of WOVEN) {
        if (k in snap) st[k] = structuredClone(snap[k]);
        else delete st[k];
    }
    for (const s of was.seeds) {
        const r = st.seeds.find(x => x.id === s.id);
        if (!r) { if (s.user && s.status !== 'dropped') st.seeds.push(structuredClone(s)); continue; }
        r.pinned = s.pinned;
        r.text = s.text;
        r.kind = s.kind;
        if (s.status === 'dropped') r.status = 'dropped';
    }
    for (const f of was.fates) {
        const r = st.fates.find(x => x.id === f.id);
        if (r && (f.peek ?? 0) > (r.peek ?? 0)) r.peek = f.peek;
    }
}

/** The last message, when it is a reply the player could swipe or regenerate. */
function swipeableLast(chat) {
    const i = (chat?.length ?? 0) - 1;
    const m = chat?.[i];
    return m && !m.is_user && !m.is_system ? i : -1;
}

/** Which reply (and swipe) a weave is about to read, or null when the chat ends on the player's turn. */
export function weaveReads(chat) {
    const i = swipeableLast(chat);
    return i < 0 ? null : { msgId: i, swipeId: chat[i].swipe_id ?? 0 };
}

/**
 * A weave is being applied: remember the plan as it stood before it, tied to the reply it read,
 * so a swipe of that reply can put it back. Several weaves on one reply keep the first "before".
 * @param {object} before wovenSnapshot taken before the weave changed anything
 * @param {{msgId:number, swipeId:number}|null} read from weaveReads
 */
export function noteWeave(st, before, read) {
    if (!read) { st.rewind = null; return; }
    if (st.rewind?.msgId === read.msgId) { st.rewind.cur = read.swipeId; return; }
    st.rewind = { msgId: read.msgId, cur: read.swipeId, before, sw: {} };
}

/**
 * The reply a weave read was swiped, regenerated or deleted: put the plan back as it stood for what is
 * on screen now. A swipe the plan was already woven for gets that plan back; a new one gets the plan
 * from before the weave, so the next weave reads the new reply.
 * @returns {'back'|'before'|null} what was put back, or null when nothing changed
 */
export function followSwipe(st, chat) {
    const r = st?.rewind;
    if (!r) return null;
    const m = chat?.[r.msgId];
    if (!m) { // the reply was deleted
        restoreWoven(st, r.before);
        st.rewind = null;
        return 'before';
    }
    const now = m.swipe_id ?? 0;
    if (now === r.cur) return null;
    r.sw[r.cur] = wovenSnapshot(st);
    const keys = Object.keys(r.sw);
    if (keys.length > MAX_SWIPE_PLANS) delete r.sw[keys.find(k => Number(k) !== r.cur)];
    const back = r.sw[now];
    restoreWoven(st, back ?? r.before);
    r.cur = now;
    return back ? 'back' : 'before';
}

/** The player changed the plan themselves (cut, release, unlock, new cycle): that is the new baseline. */
export function forgetRewind(st) {
    if (st) st.rewind = null;
}

// ---------------------------------------------------------------- seeds vs swipes

/** Is the message (and swipe) that produced this still the one on screen? */
export function onScreen(chat, ref) {
    if (!ref || !Number.isInteger(ref.msgId)) return true; // added by the user, or carried from an earlier chat
    const m = chat?.[ref.msgId];
    if (!m) return false;
    const cur = Number.isInteger(m.swipe_id) ? m.swipe_id : 0;
    return (ref.swipeId ?? 0) === cur;
}

/** Latest on-screen evolution of a seed (text/question), or null if untouched. */
function latestSeedUpdate(chat, s) {
    if (!Array.isArray(s?.updates) || !s.updates.length) return null;
    for (let i = s.updates.length - 1; i >= 0; i--) {
        if (onScreen(chat, s.updates[i])) return s.updates[i];
    }
    return null;
}

/**
 * Seeds as they stand on screen now: dormant (from a swiped-away reply) ones left out,
 * paid seeds whose payoff was swiped away count as open again, and swipe-safe updates apply.
 */
export function liveSeeds(st, chat) {
    const out = [];
    for (const s of st.seeds) {
        if (s.status === 'dropped') continue;
        if (!onScreen(chat, s)) continue;
        const paid = s.status === 'paid' && onScreen(chat, s.paidBy);
        const up = latestSeedUpdate(chat, s);
        out.push({
            ...s,
            text: up?.text || s.text,
            question: up?.question || s.question,
            status: paid ? 'paid' : 'open',
        });
    }
    return out;
}

/** Remove seeds, updates, beat completion and payoffs that point past the end of the chat (deleted messages, branches). */
export function trimToChat(st, chat) {
    const len = chat?.length ?? 0;
    const before = st.seeds.length;
    const past = r => r && Number.isInteger(r.msgId) && r.msgId >= len;
    st.seeds = st.seeds.filter(s => !Number.isInteger(s.msgId) || s.msgId < len);
    for (const s of st.seeds) {
        if (s.status === 'paid' && past(s.paidBy)) {
            s.status = 'open';
            s.paidBy = null;
        }
        if (Array.isArray(s.updates)) s.updates = s.updates.filter(u => !past(u));
    }
    if (past(st.beatDone)) st.beatDone = null;
    for (const sec of st.secrets ?? []) {
        if (Array.isArray(sec.clues)) sec.clues = sec.clues.filter(c => !past(c));
        if (Array.isArray(sec.learned)) sec.learned = sec.learned.filter(l => !past(l));
        if (past(sec.revealed)) sec.revealed = null;
    }
    return before - st.seeds.length;
}

const normText = t => String(t ?? '').toLowerCase().replace(/[\s"'“”‘’.,!?…:;()\-–—]+/g, '');

/**
 * Scout answers worth keeping: a thread must name the open question it leaves. Props and actions that
 * finish inside the scene cannot, so they drop out here whatever the model claims.
 */
export function acceptSeedItems(items, max) {
    return (Array.isArray(items) ? items : [])
        .filter(it => String(it?.text ?? '').trim() && String(it?.question ?? '').trim().length >= 4)
        .slice(0, max);
}

/** Add seeds found by the Scout. Skips near-duplicates. Returns the added seeds. */
export function addSeeds(st, items, ref, phase) {
    const known = new Set();
    for (const s of st.seeds) {
        if (s.status === 'dropped') continue;
        known.add(normText(s.text));
        for (const u of s.updates ?? []) known.add(normText(u.text));
    }
    const added = [];
    for (const it of items ?? []) {
        const text = String(it?.text ?? '').trim().slice(0, 240);
        const key = normText(text);
        if (!text || key.length < 3 || known.has(key)) continue;
        known.add(key);
        const seed = {
            id: 's' + st.nextSeed++,
            text,
            kind: normKind(it.kind),
            question: str(it.question, 200),
            msgId: ref?.msgId ?? null,
            swipeId: ref?.swipeId ?? 0,
            phase: phase ?? 'setup',
            arc: st.arc?.index ?? 1,
            fates: [],
            status: 'open',
            paidBy: null,
            user: !!ref?.user,
        };
        st.seeds.push(seed);
        added.push(seed);
    }
    return added;
}

/**
 * Record swipe-safe developments on existing open seeds (e.g. a sealed letter was opened and revealed a key).
 * Keeps the original seed id, setup phase and fate links; swiping the reply away reverts to the prior wording.
 */
export function updateSeeds(st, chat, items, ref, max = 2) {
    if (!Array.isArray(items) || !items.length || !ref || !Number.isInteger(ref.msgId)) return 0;
    const at = { msgId: ref.msgId, swipeId: ref.swipeId ?? 0 };
    const seen = new Set();
    let n = 0;
    for (const it of items) {
        if (n >= max) break;
        const id = String(it?.id ?? '').trim();
        const text = String(it?.text ?? '').trim().slice(0, 240);
        const question = str(it?.question, 200);
        if (!id || !text || seen.has(id)) continue;
        const s = st.seeds.find(x => x.id === id);
        if (!s || s.status !== 'open' || !onScreen(chat, s)) continue;
        if (Number.isInteger(s.msgId) && s.msgId >= at.msgId) continue;
        const cur = latestSeedUpdate(chat, s);
        const curText = cur?.text || s.text;
        const curQ = cur?.question || s.question || '';
        if (normText(text) === normText(curText) && (!question || normText(question) === normText(curQ))) continue;
        seen.add(id);
        s.updates = Array.isArray(s.updates) ? s.updates : [];
        if (s.updates.some(u => u.msgId === at.msgId && (u.swipeId ?? 0) === at.swipeId)) continue;
        s.updates.push({ text, question: question || curQ, ...at });
        if (s.updates.length > 6) s.updates.shift();
        n++;
    }
    return n;
}

/** True when a beat (or sandbox hooks) is queued and has not been completed on screen yet. */
export function hasPendingBeat(st, chat) {
    if (!st) return false;
    if (st.shape === 'sandbox' && st.hooks?.length) return true;
    return Boolean(String(st.beat ?? '').trim() && !(st.beatDone && onScreen(chat, st.beatDone)));
}

/** True when the Architect's current beat is ready to be sent to the writer (not held and not yet completed). */
export function beatActive(st, chat) {
    if (!st || st.holdBeat) return false;
    return Boolean(String(st.beat ?? '').trim() && !(st.beatDone && onScreen(chat, st.beatDone)));
}

/** Drop the current pending beat (and sandbox hooks) without revealing it. Returns true if anything was cleared. */
export function skipBeat(st) {
    if (!st) return false;
    const had = Boolean(String(st.beat ?? '').trim() || (st.shape === 'sandbox' && st.hooks?.length));
    st.beat = '';
    st.beatDone = null;
    if (st.shape === 'sandbox' && Array.isArray(st.hooks)) st.hooks = [];
    return had;
}

/** Mark the current beat as played out on screen (swipe-safe). Returns true when newly marked. */
export function applyScoutBeat(st, out, ref) {
    if (out?.beatDone !== true || !String(st?.beat ?? '').trim()) return false;
    if (!ref || !Number.isInteger(ref.msgId)) return false;
    st.beatDone = { msgId: ref.msgId, swipeId: ref.swipeId ?? 0 };
    return true;
}

/** Mark seeds as paid off by the message ref. Only open, on-screen seeds count. */
export function paySeeds(st, chat, ids, ref) {
    const set = new Set((ids ?? []).map(String));
    let n = 0;
    for (const s of st.seeds) {
        if (!set.has(s.id) || s.status !== 'open' || !onScreen(chat, s)) continue;
        if (Number.isInteger(ref?.msgId) && Number.isInteger(s.msgId) && s.msgId >= ref.msgId) continue; // can't pay off in the same reply
        s.status = 'paid';
        s.paidBy = ref ? { msgId: ref.msgId, swipeId: ref.swipeId ?? 0 } : null;
        n++;
    }
    return n;
}

// ---------------------------------------------------------------- fates

const FATE_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** Next unused fate id (A, B, C … then A2, B2 …). */
export function nextFateId(st) {
    const used = new Set(st.fates.map(f => f.id));
    for (let round = 1; ; round++) {
        for (const ch of FATE_LETTERS) {
            const id = round === 1 ? ch : ch + round;
            if (!used.has(id)) return id;
        }
    }
}

const strList = (v, max = 6) => (Array.isArray(v) ? v : v ? [v] : []).map(x => String(x ?? '').trim()).filter(Boolean).slice(0, max);
const str = (v, max = 600) => String(v ?? '').trim().slice(0, max);
/** Prose that may be long: cut at the end of a sentence (or at least a word) and mark the cut. */
export function clipProse(v, max) {
    const t = String(v ?? '').trim().replace(/\s+/g, ' ');
    if (t.length <= max) return t;
    const cut = t.slice(0, max - 1);
    const ends = [...cut.matchAll(/[.!?。！？…"”'’)](?=\s)|[ๆฯ](?=\s)/g)].map(m => m.index + 1);
    const sentence = ends.length ? ends[ends.length - 1] : -1;
    const space = cut.lastIndexOf(' ');
    const at = sentence >= max * 0.6 ? sentence : space >= max * 0.6 ? space : cut.length;
    return cut.slice(0, at).trimEnd() + '…';
}
const TRUTH_MAX = 1200;
const ENDING_MAX = 900;

/** Mark a fate pruned and turn seeds that only it used into red herrings. */
export function pruneFate(st, fate, at, reason) {
    fate.status = 'pruned';
    fate.prunedAt = at;
    fate.pruneReason = str(reason, 200);
    markHerrings(st);
    st.history.push({ at, event: 'pruned', fate: fate.id });
}

/** A seed whose fates are all pruned becomes a red herring (shown as open to the user). */
export function markHerrings(st) {
    const status = new Map(st.fates.map(f => [f.id, f.status]));
    for (const s of st.seeds) {
        if (!s.fates?.length) continue;
        s.herring = s.fates.every(id => status.get(id) === 'pruned');
    }
}

/**
 * Apply one Architect answer.
 * @param {object} st state
 * @param {object} out parsed JSON from the Architect
 * @param {{at:number, prog:object}} o at = chat length when asked
 * @returns {{added:string[], pruned:string[], locked:string[], changed:boolean}}
 */
export function applyArchitect(st, out, { at, prog, noRush = false }) {
    const res = { added: [], pruned: [], locked: [], changed: false };
    if (!out || typeof out !== 'object') return res;
    const lays = layers(st);
    const room = Object.fromEntries(lays.map(l => [l, spawnRoom(st, prog, l)]));

    for (const raw of Array.isArray(out.fates) ? out.fates : []) {
        if (!raw || typeof raw !== 'object') continue;
        const layer = lays.includes(raw.layer) ? raw.layer : lays[0];
        const fate = st.fates.find(f => f.id === String(raw.id ?? '') && f.status !== 'pruned');
        if (fate) {
            // update an existing fate; a locked fate keeps its truth
            if (fate.status !== 'locked' && raw.truth) fate.truth = clipProse(raw.truth, TRUTH_MAX);
            if (raw.twists) fate.twists = strList(raw.twists, 4).map(x => clipProse(x, 400));
            if (raw.ending) fate.ending = clipProse(raw.ending, ENDING_MAX);
            if (raw.scent) fate.scent = str(raw.scent, 40);
            if (raw.shadow) fate.shadow = str(raw.shadow, 200);
            if (raw.needs) fate.needs = strList(raw.needs, 12);
            if (Number.isFinite(Number(raw.score))) fate.score = clamp(Math.round(Number(raw.score)), 0, 100);
            fate.lowStreak = fate.score < 25 ? (fate.lowStreak ?? 0) + 1 : 0;
            fate.rated = (fate.rated ?? 0) + 1;
            if (fate.status === 'alive') {
                const others = alive(st, fate.layer).filter(f => f !== fate).length;
                if (others > 0 && (raw.contradicted === true || fate.lowStreak >= 2)) {
                    pruneFate(st, fate, at, raw.reason || (raw.contradicted ? 'ขัดกับเรื่องที่เกิดขึ้นจริง' : 'คะแนนต่ำติดกัน'));
                    res.pruned.push(fate.id);
                } else if (raw.contradicted === true) {
                    // the last fate of its layer, and the story went where it cannot follow: start the layer over
                    pruneFate(st, fate, at, raw.reason || 'เรื่องแหวกไปทางที่ชะตานี้ตามไม่ได้แล้ว');
                    restartLayer(st, fate.layer);
                    res.pruned.push(fate.id);
                    res.restarted = [...(res.restarted ?? []), fate.layer];
                }
            } else if (fate.status === 'locked' && typeof raw.unreachable === 'boolean') {
                // the Architect's flag that the locked truth can no longer come true; the player decides
                if (!raw.unreachable) delete fate.stuck;
                else if (!fate.stuck) { fate.stuck = { at, reason: clipProse(raw.reason, 300), seen: false }; res.stuck = [...(res.stuck ?? []), fate.id]; }
            }
            res.changed = true;
            continue;
        }
        if (!raw.truth || room[layer] <= 0) continue;
        const broken = breaksProtection(raw, st.protected);
        if (broken) { res.blocked = [...(res.blocked ?? []), broken]; continue; }
        room[layer]--;
        const id = nextFateId(st);
        st.fates.push({
            id, layer,
            arc: layer === 'arc' ? st.arc.index : null,
            cycle: st.cycle,
            truth: clipProse(raw.truth, TRUTH_MAX), twists: strList(raw.twists, 4).map(x => clipProse(x, 400)), ending: clipProse(raw.ending, ENDING_MAX),
            scent: str(raw.scent, 40), shadow: str(raw.shadow, 200), needs: strList(raw.needs, 12), tone: normTone(raw.tone),
            harm: (Array.isArray(raw.harm) ? raw.harm : []).slice(0, 6).map(h => ({ name: str(h?.name, 60), role: str(h?.role, 20) })),
            score: Number.isFinite(Number(raw.score)) ? clamp(Math.round(Number(raw.score)), 0, 100) : 50,
            lowStreak: 0, status: 'alive', bornAt: at, prunedAt: null, pruneReason: '', lockedAt: null, peek: 0,
        });
        // the Architect may refer to its new fate by the id it proposed
        if (raw.id && String(raw.id) !== id) remapFateId(out, String(raw.id), id);
        res.added.push(id);
        res.changed = true;
    }
    if (res.added.length) st.cutPending = false;

    // seed ↔ fate links
    const fateIds = new Set(st.fates.filter(f => f.status !== 'pruned').map(f => f.id));
    if (out.seedFates && typeof out.seedFates === 'object') {
        for (const [sid, ids] of Object.entries(out.seedFates)) {
            const s = st.seeds.find(x => x.id === sid);
            if (s) { s.fates = strList(ids, 8).filter(id => fateIds.has(id) || st.fates.some(f => f.id === id)); res.changed = true; }
        }
    }
    for (const f of st.fates) {
        if (f.status === 'pruned') continue;
        for (const sid of f.needs ?? []) {
            const s = st.seeds.find(x => x.id === sid);
            if (s && !s.fates.includes(f.id)) s.fates.push(f.id);
        }
    }
    markHerrings(st);

    // locking
    for (const layer of lays) {
        const r = lockIfDue(st, prog, layer, at);
        if (r) res.locked.push(r);
    }

    if (typeof out.beat === 'string') {
        const nextBeat = str(out.beat, 400);
        if (nextBeat !== st.beat || !nextBeat) st.beatDone = null;
        st.beat = nextBeat;
    }
    // seeds the story has moved on from: they stop being sent (the player's own and pinned ones never fade)
    if (Array.isArray(out.stale)) {
        const used = new Set(st.fates.filter(f => f.status === 'alive' || f.status === 'locked').flatMap(f => f.needs ?? []));
        for (const id of strList(out.stale, 20)) {
            const x = st.seeds.find(y => y.id === id);
            if (x && x.status === 'open' && !x.user && !x.pinned && !used.has(x.id)) { x.faded = true; res.faded = (res.faded ?? 0) + 1; }
        }
    }
    if (Array.isArray(out.hooks)) st.hooks = strList(out.hooks, 3).map(h => h.slice(0, 200));
    if (Array.isArray(out.threads) && shapeOf(st.shape).threads) mergeThreads(st, out.threads);
    if (Array.isArray(out.tensions)) mergeTensions(st, out.tensions);
    if (Array.isArray(out.focus)) st.focus = strList(out.focus, 3).filter(id => st.seeds.some(s => s.id === id));
    if (Array.isArray(out.secrets)) mergeSecrets(st, out.secrets);
    if (out.pace === 'slower') st.shift = clamp((st.shift || 0) + 0.05, SHIFT_FAST_MIN, SHIFT_SLOW_MAX);
    else if (out.pace === 'faster' && !noRush) st.shift = clamp((st.shift || 0) - 0.05, SHIFT_FAST_MIN, SHIFT_SLOW_MAX);
    if (typeof out.arcSummary === 'string' && out.arcSummary.trim()) st.arcSummaryDraft = str(out.arcSummary, 600);
    st.lastArchitectAt = at;
    return res;
}

// ---------------------------------------------------------------- secrets of locked fates

/**
 * A secret: { id, text, layer, arc, stage: 'crisis'|'climax', hiddenFrom[], when, changes, clueIdeas[],
 *             clues: [{text, msgId, swipeId}], learned: [{who, msgId, swipeId}], revealed: {msgId, swipeId}|null }
 * Clues, learned and revealed are tied to the reply that showed them, like seeds: swipe that reply
 * away and they no longer count.
 */
export function normSecret(x, st) {
    const lays = st ? layers(st) : ['main', 'arc'];
    const layer = lays.includes(x?.layer) ? x.layer : 'main';
    return {
        id: String(x?.id ?? ''),
        text: str(x?.text, 300),
        layer,
        arc: layer === 'arc' ? (Number.isInteger(x?.arc) ? x.arc : st?.arc?.index ?? 1) : null,
        stage: String(x?.stage ?? '').toLowerCase() === 'crisis' ? 'crisis' : 'climax',
        hiddenFrom: strList(x?.hiddenFrom, 8),
        when: str(x?.when, 300),
        changes: str(x?.changes, 300),
        clueIdeas: strList(x?.clueIdeas, 4),
        clues: Array.isArray(x?.clues) ? x.clues : [],
        learned: Array.isArray(x?.learned) ? x.learned : [],
        revealed: x?.revealed && typeof x.revealed === 'object' ? x.revealed : null,
    };
}

function nextSecretId(list) {
    const n = Math.max(0, ...list.map(s => Number(String(s.id).replace(/^K/, '')) || 0));
    return 'K' + (n + 1);
}

/**
 * Merge the Architect's secrets. Known ids are refined (stage, hidden-from, timing, consequences, clue ideas);
 * a secret's text never changes; new ones get the next id; nothing is dropped, revealed ones stay.
 */
export function mergeSecrets(st, list) {
    const cur = (Array.isArray(st.secrets) ? st.secrets : []).map(x => normSecret(x, st));
    for (const s of cur) if (!s.id) s.id = nextSecretId(cur);
    for (const raw of Array.isArray(list) ? list : []) {
        const x = typeof raw === 'string' ? { text: raw } : raw;
        if (!x || typeof x !== 'object') continue;
        const found = x.id && cur.find(s => s.id === String(x.id));
        if (found) {
            if (x.stage !== undefined) found.stage = String(x.stage).toLowerCase() === 'crisis' ? 'crisis' : 'climax';
            if (x.hiddenFrom) found.hiddenFrom = strList(x.hiddenFrom, 8);
            if (x.when) found.when = str(x.when, 300);
            if (x.changes) found.changes = str(x.changes, 300);
            if (x.clueIdeas) found.clueIdeas = strList(x.clueIdeas, 4);
            continue;
        }
        const text = str(x.text, 300);
        if (!text || cur.some(s => normText(s.text) === normText(text))) continue;
        if (cur.filter(s => !s.revealed).length >= 8) continue;
        cur.push(normSecret({ ...x, id: nextSecretId(cur), text }, st));
    }
    st.secrets = cur;
    return cur;
}

const sameName = (a, b) => {
    const x = String(a ?? '').trim().toLowerCase();
    const y = String(b ?? '').trim().toLowerCase();
    return !!x && !!y && (x === y || x.includes(y) || y.includes(x));
};

const isReader = n => /\breader\b|ผู้อ่าน/i.test(String(n ?? ''));

/** A secret as it stands on screen now. */
export function secretView(chat, sec) {
    const clues = (sec.clues ?? []).filter(c => onScreen(chat, c));
    const learned = [...new Set((sec.learned ?? []).filter(l => onScreen(chat, l)).map(l => l.who))];
    const revealed = sec.revealed && onScreen(chat, sec.revealed) ? sec.revealed : null;
    // once it is out on the page, the reader knows it; characters still have to find out
    const unknownTo = (sec.hiddenFrom ?? []).filter(n => !learned.some(w => sameName(w, n)) && !(revealed && isReader(n)));
    return { ...sec, clues, learned, revealed, unknownTo };
}

/** Secrets that belong to what is locked right now (current act for act secrets). */
export function activeSecrets(st, chat) {
    return (st.secrets ?? [])
        .filter(sec => lockedFate(st, sec.layer) && (sec.layer !== 'arc' || (sec.arc ?? st.arc.index) === st.arc.index))
        .map(sec => secretView(chat, normSecret(sec, st)));
}

/**
 * Apply what the Scout saw a reply do to the live secrets (numbered as it was shown them).
 * @returns {{clues:number, learned:number, revealed:string[], leaked:string[]}} leaked = revealed while still held back
 */
export function applyScoutSecrets(st, chat, out, live, ref, heldIds = new Set()) {
    const res = { clues: 0, learned: 0, revealed: [], leaked: [] };
    if (!out || !live?.length || !ref || !Number.isInteger(ref.msgId)) return res;
    const real = v => st.secrets.find(x => x.id === v?.id);
    const pick = n => real(live[Number(n) - 1]);
    const at = { msgId: ref.msgId, swipeId: ref.swipeId ?? 0 };
    const sameRef = r => r && r.msgId === at.msgId && (r.swipeId ?? 0) === at.swipeId;
    for (const c of Array.isArray(out.clues) ? out.clues : []) {
        const sec = pick(c?.n ?? c?.secret);
        const text = str(c?.text, 200);
        if (!sec || !text) continue;
        sec.clues = Array.isArray(sec.clues) ? sec.clues : [];
        if (sec.clues.some(sameRef)) continue; // one clue per secret per reply
        sec.clues.push({ text, ...at });
        if (sec.clues.length > 12) sec.clues.shift();
        res.clues++;
    }
    for (const l of Array.isArray(out.learned) ? out.learned : []) {
        const sec = pick(l?.n ?? l?.secret);
        const who = (sec?.hiddenFrom ?? []).find(n => sameName(n, l?.who));
        if (!sec || !who) continue;
        sec.learned = Array.isArray(sec.learned) ? sec.learned : [];
        if (secretView(chat, sec).learned.some(w => sameName(w, who))) continue;
        sec.learned.push({ who, ...at });
        res.learned++;
    }
    const revealedNums = [...(Array.isArray(out.revealed) ? out.revealed : []), ...(Array.isArray(out.leaked) ? out.leaked : [])];
    for (const n of new Set(revealedNums.map(Number))) {
        const sec = pick(n);
        if (!sec || secretView(chat, sec).revealed) continue;
        sec.revealed = { ...at };
        res.revealed.push(sec.id);
        if (heldIds.has(sec.id)) res.leaked.push(sec.id);
    }
    return res;
}

function remapFateId(out, from, to) {
    if (out.seedFates) for (const k of Object.keys(out.seedFates)) {
        out.seedFates[k] = strList(out.seedFates[k], 8).map(x => (x === from ? to : x));
    }
}

/** Lock a layer when its lock point has passed (or when only one fate is left after the spawn window). */
export function lockIfDue(st, prog, layer, at) {
    if (lockedFate(st, layer)) return null;
    const live = alive(st, layer);
    if (!live.length) return null;
    const point = lockPoint(st, layer);
    const p = Math.max(0, layerProgress(st, prog, layer) - clamp(Number(st.shift) || 0, 0, SHIFT_SLOW_MAX));
    const due = point != null && p >= point;
    const lastOne = live.length === 1 && p >= SPAWN_UNTIL && !st.cutPending;
    if (!due && !lastOne) return null;
    // a layer that started over: its new fates get scored once before one can become the truth
    if (st.lockHold?.[layer] && !live.some(f => f.rated || f.bornAt < at)) return null;
    const best = [...live].sort((a, b) => (fateRank(st, b) - fateRank(st, a)) || (a.bornAt - b.bornAt))[0];
    if (st.lockHold) delete st.lockHold[layer];
    best.status = 'locked';
    best.lockedAt = at;
    for (const f of live) if (f !== best) pruneFate(st, f, at, 'อีกชะตาถูกเลือกเป็นความจริง');
    st.history.push({ at, event: 'locked', fate: best.id });
    return best.id;
}

/**
 * A layer with no fates left starts over: new fates may be born past the spawn window, and none
 * locks until the Architect has scored them once (so a fresh truth is chosen, not the first one written).
 */
export function restartLayer(st, layer) {
    st.cutPending = true;
    st.lockHold = { ...(st.lockHold ?? {}), [layer]: true };
}

/** "ตัดด้าย": throw away every unlocked fate; the Architect writes new ones next. */
export function cutThreads(st, at) {
    const live = alive(st);
    for (const f of live) pruneFate(st, f, at, 'ตัดด้าย (ผู้เล่นขอชะตาใหม่)');
    for (const l of new Set(live.map(f => f.layer))) restartLayer(st, l);
    return live.length;
}

/** Locked fates the Architect says can no longer come true and the player has not answered yet. */
export function stuckFates(st) {
    return (st?.fates ?? []).filter(f => f.status === 'locked' && f.stuck && !f.stuck.seen);
}

/**
 * Let go of a locked truth the story can no longer reach: the fate joins the archive, the notebook
 * of its layer (this act's, for an act) goes with it, and the layer starts over from where the story is.
 */
export function releaseFate(st, id, at) {
    const f = st.fates.find(x => x.id === id && x.status === 'locked');
    if (!f) return false;
    const mine = sec => sec.layer === f.layer && (f.layer !== 'arc' || (sec.arc ?? st.arc.index) === (f.arc ?? st.arc.index));
    f.secrets = (st.secrets ?? []).filter(mine);
    st.secrets = (st.secrets ?? []).filter(sec => !mine(sec));
    delete f.stuck;
    f.released = true;
    pruneFate(st, f, at, 'ความจริงที่ล็อกไว้ไปต่อไม่ได้แล้ว (ผู้เล่นปลดล็อก)');
    restartLayer(st, f.layer);
    st.history.push({ at, event: 'released', fate: f.id });
    return true;
}

/** Fates locked at or after this chat length are unlocked (the chat was rewound before the lock). */
export function lockedPastChat(st, chat) {
    const len = chat?.length ?? 0;
    return st.fates.filter(f => f.status === 'locked' && Number.isInteger(f.lockedAt) && f.lockedAt > len);
}
export function unlockFate(st, id) {
    const f = st.fates.find(x => x.id === id && x.status === 'locked');
    if (!f) return false;
    f.status = 'alive';
    f.lockedAt = null;
    delete f.stuck;
    return true;
}

/**
 * Close the current arc if it has run its length: the locked arc fate becomes a summary,
 * unlocked arc fates are pruned. Returns true when a new arc started.
 */
export function advanceArc(st, chat, prog) {
    const size = sizeOf(st.size);
    if (!size.arcs || prog.arc == null || prog.arc < 1) return false;
    if (size.arcs !== Infinity && st.arc.index >= size.arcs) return false;
    if (size.arcs === Infinity && st.finale) return false;
    const at = chat?.length ?? 0;
    const locked = lockedFate(st, 'arc');
    st.arc.summaries.push({
        index: st.arc.index,
        summary: st.arcSummaryDraft || (locked ? locked.truth : ''),
        endedAt: at,
    });
    if (locked) { locked.status = 'done'; locked.doneAt = at; }
    for (const f of alive(st, 'arc')) pruneFate(st, f, at, `องก์ ${st.arc.index} จบแล้ว`);
    st.arc = { index: st.arc.index + 1, startedAt: at, summaries: st.arc.summaries };
    st.arcSummaryDraft = '';
    st.arcFloor = 0;
    st.history.push({ at, event: 'arc', index: st.arc.index });
    return true;
}

/** Start a new cycle (ภาคใหม่) after the end: keep open seeds, archive the rest. */
export function newCycle(st, chat) {
    const at = chat?.length ?? 0;
    const truth = st.fates.filter(f => f.status === 'locked' || f.status === 'done').map(f => f.truth).filter(Boolean);
    st.past.push({ cycle: st.cycle, truths: truth, endedAt: at });
    for (const f of st.fates) if (f.status === 'locked' || f.status === 'alive') { f.status = 'done'; f.doneAt = at; }
    st.cycle++;
    st.startedAt = at;
    st.arc = { index: 1, startedAt: at, summaries: [] };
    st.finale = false;
    st.ended = false;
    st.progressFloor = 0;
    st.arcFloor = 0;
    st.shift = 0;
    st.beat = '';
    st.beatDone = null;
    st.focus = [];
    st.secrets = [];
    st.lastArchitectAt = -1;
    st.rewind = null;
}

// ---------------------------------------------------------------- what the story writer gets

export const DEFAULT_TEMPLATE = `[Author's private notes. Never mention these notes or reveal them directly; let them quietly shape the story.
{{phase}}
{{beat}}
{{seeds}}
{{secrets}}]`;

/** Seeds to hand the writer this turn (max 3). */
export function pickFocus(st, chat, prog, max = 3) {
    const live = liveSeeds(st, chat).filter(s => s.status === 'open' && !s.faded);
    const byId = new Map(live.map(s => [s.id, s]));
    const out = [];
    for (const id of st.focus ?? []) if (byId.has(id) && out.length < max) out.push(byId.get(id));
    if (!out.length) {
        // no Architect pick yet: seeds that serve the most living fates, user seeds first, herrings last, oldest first
        const aliveIds = new Set(st.fates.filter(f => f.status === 'alive' || f.status === 'locked').map(f => f.id));
        const rank = s => (s.user ? 10 : 0) + (s.fates ?? []).filter(id => aliveIds.has(id)).length - (s.herring ? 1 : 0);
        const sorted = [...live].sort((a, b) => rank(b) - rank(a) || (a.msgId ?? 0) - (b.msgId ?? 0));
        for (const s of sorted) if (out.length < Math.min(max, 2)) out.push(s);
    }
    // the ouroboros rule: near the end, at least one seed from the setup comes back
    if (['climax', 'resolution'].includes(prog.mainPhase) && !out.some(s => s.phase === 'setup')) {
        const early = live.find(s => s.phase === 'setup');
        if (early) { if (out.length >= max) out.pop(); out.push(early); }
    }
    return out;
}

/** Locked truths: held back, free to come out (at their stage: crisis or climax of their layer), or already out. */
export function secretsByTiming(st, prog, chat = []) {
    const hold = [];
    const free = [];
    const revealed = [];
    for (const v of activeSecrets(st, chat)) {
        if (v.revealed) { revealed.push(v); continue; }
        const ph = v.layer === 'arc' ? prog.arcPhase : prog.mainPhase;
        const openAt = v.stage === 'crisis' ? 'crisis' : 'climax';
        (phaseIndex(ph) >= phaseIndex(openAt) ? free : hold).push(v);
    }
    return { hold, free, revealed };
}

/** How long after its reveal a truth keeps reminding the writer to play out what it changes. */
export const AFTERMATH_MESSAGES = 40;

function secretLines(v, { ideas = false, when = false } = {}) {
    const lines = [`- ${v.text}`];
    if (v.unknownTo.length) lines.push(`  Still unknown to: ${v.unknownTo.join(', ')}`);
    if (v.learned.length) lines.push(`  Already knows: ${v.learned.join(', ')}`);
    if (when && v.when) lines.push(`  Comes out when: ${v.when}`);
    if (ideas && v.clueIdeas.length) lines.push(`  Clue ideas (small, could mean something else; most turns carry none): ${v.clueIdeas.slice(0, 2).join(' / ')}`);
    if (v.clues.length) lines.push(`  Clues already planted: ${v.clues.slice(-2).map(c => c.text).join(' / ')}`);
    return lines.join('\n');
}

/** The text injected into the chat for the story writer. Empty string = nothing to send. */
export function buildInjection(st, chat, template = DEFAULT_TEMPLATE, { player = '' } = {}) {
    if (!st || st.ended) return '';
    const prog = progressOf(st, chat);
    const size = sizeOf(st.size);
    const pct = Math.round(Math.min(1, size.arcs ? prog.arc : prog.main) * 100);
    let phase = `Story phase: ${phaseInfo(prog.phase).guide} (about ${pct}% through${size.arcs ? ` act ${st.arc.index}` : ''})`;
    if (size.arcs && prog.mainPhase !== prog.phase) phase += `\nThe story as a whole is in its ${prog.mainPhase} phase.`;
    if (prog.done) phase += '\nThe planned length is reached: steer toward a satisfying close.';
    const tone = !['climax', 'resolution'].includes(prog.phase) ? intensityOf(st.intensity).writer : '';
    if (tone) phase += `\n${tone}`;
    const mood = moodLine(st.moods, 'writer');
    if (mood) phase += `\n${mood}`;
    let beat = beatActive(st, chat) ? `Next beat: ${st.beat}` : '';
    if (!st.holdBeat && st.shape === 'sandbox' && st.hooks?.length) beat = `Hooks the world could offer (the player may take or ignore them; never force one):\n${st.hooks.map(h => `- ${h}`).join('\n')}`;
    const focus = pickFocus(st, chat, prog);
    const seeds = focus.length ? `Threads worth picking up (weave them in subtly, no exposition):\n${focus.map(s => `- ${s.text}`).join('\n')}` : '';
    const { hold, free, revealed } = secretsByTiming(st, prog, chat);
    const recent = revealed.filter(v => !Number.isInteger(v.revealed.msgId) || (chat?.length ?? 0) - v.revealed.msgId <= AFTERMATH_MESSAGES);
    const secrets = [
        hold.length ? `Hidden truths. Do not reveal them yet; hint at most. Characters guard, avoid or pursue them:\n${hold.map(v => secretLines(v, { ideas: true })).join('\n')}` : '',
        free.length ? `Truths that may now come out, at the right dramatic moment:\n${free.map(v => secretLines(v, { when: true })).join('\n')}` : '',
        recent.length ? `Already revealed. Keep playing out what each one changes; a revealed truth is never dropped:\n${recent.map(v => `- ${v.text}${v.changes ? ` → ${v.changes}` : ''}${v.unknownTo.length ? ` (still unknown to: ${v.unknownTo.join(', ')})` : ''}`).join('\n')}` : '',
        hold.length || free.length ? 'If the player\'s character reaches the place or person where a hidden truth is kept, they find it. Protect truths by making them hard or costly to reach, never by refusing an answer that is in front of them.' : '',
    ].filter(Boolean).join('\n');
    // character threads of the characters on stage (at most two), as part of the seeds block
    let threadText = '';
    if (shapeOf(st.shape).threads && st.threads?.length) {
        const stage = onStageNames(chat, (st.threads ?? []).map(t => t.name)).map(n => n.toLowerCase());
        const on = st.threads.filter(t => t.status !== 'resolved' && stage.some(n => sameNameLoose(n, t.name))).slice(0, 2);
        if (on.length) threadText = `Character threads in this scene (each character has their own story; hint at a secret at most):\n${on.map(t => `- ${t.name}${t.want ? `: wants ${t.want}` : ''}${t.secret ? `; hides: ${t.secret}` : ''}${t.next ? `; next for them: ${t.next}` : ''}`).join('\n')}`;
    }
    const tensionText = tensionLines(st, chat, prog, player);
    const seedsAll = [seeds, threadText, tensionText].filter(Boolean).join('\n');
    const fill = { phase, beat, seeds: seedsAll, secrets };
    const tpl = String(template || DEFAULT_TEMPLATE);
    let text = tpl.replace(/\{\{(phase|beat|seeds|secrets)\}\}/g, (_, k) => fill[k]);
    text = text.replace(/\n{2,}/g, '\n').trim();
    return text;
}

// ---------------------------------------------------------------- text helpers

/** Strip reasoning blocks, HTML, status JSON and code from a chat message. */
export function cleanMessage(text) {
    return String(text ?? '')
        .replace(/<(think|thinking|reasoning)>[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ')
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/[ \t]+/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

/** Keep the start and the end of a text that is too long (a reply's newest events are often at its end). */
export function headTail(text, max) {
    const t = String(text ?? '');
    if (t.length <= max) return t;
    const head = Math.floor(max * 0.6);
    return `${t.slice(0, head)}\n…\n${t.slice(t.length - (max - head))}`;
}

/**
 * Recent messages as "#i Name: text", newest last, within a character budget.
 * `from` is the first message number to include (messages keep their own blank lines, so never split the result on them).
 */
export function recentTranscript(chat, budgetChars, until = chat?.length ?? 0, from = 0) {
    const lines = [];
    let used = 0;
    for (let i = Math.min(until, chat?.length ?? 0) - 1; i >= Math.max(0, from); i--) {
        const m = chat[i];
        if (!visible(m)) continue;
        const t = cleanMessage(m.mes);
        if (!t) continue;
        const line = `#${i} ${m.name ?? (m.is_user ? 'User' : 'Bot')}: ${t}`;
        if (used + line.length > budgetChars && lines.length) break;
        lines.push(headTail(line, budgetChars));
        used += line.length;
    }
    return lines.reverse().join('\n\n');
}

/** Characters the live Scout needs to read the new messages whole (plus a little lead-in), within [min, max]. */
export function scoutBudget(chat, targets, min = 6000, max = 32000) {
    const need = (targets ?? []).reduce((n, i) => n + cleanMessage(chat?.[i]?.mes).length + 40, 0) + 1500;
    return Math.max(min, Math.min(max, need));
}

/**
 * Walk one JSON value from the start of `t` and mend what models get wrong: raw line breaks and
 * unescaped quotes inside strings, trailing commas, and an answer cut off mid-way (the unfinished
 * last item of a list is dropped whole and the open brackets are closed). Stops at the end of the first value, so
 * prose after it is ignored. Returns the mended text and whether it had to be cut.
 */
function mendJson(t) {
    let out = '';
    const stack = [];
    let inStr = false;
    const cuts = []; // places a cut-off answer can end cleanly: { len, close }
    const safe = () => { cuts.push({ len: out.length, close: stack.join('') }); };
    for (let i = 0; i < t.length; i++) {
        const c = t[i];
        if (inStr) {
            if (c === '\\') { out += c + (t[i + 1] ?? ''); i++; continue; }
            if (c === '"') {
                const next = t.slice(i + 1).match(/^\s*(.?)/)[1];
                if (next === '' || ',:}]'.includes(next)) { inStr = false; out += c; }
                else out += '\\"'; // a quote inside the text (dialogue), not the end of the string
                continue;
            }
            if (c === '\n') out += '\\n';
            else if (c === '\r') out += '\\r';
            else if (c === '\t') out += '\\t';
            else if (c < ' ') out += ' ';
            else out += c;
            continue;
        }
        if (c === '"') { inStr = true; out += c; continue; }
        if (c === '{' || c === '[') { stack.push(c === '{' ? '}' : ']'); out += c; safe(); continue; }
        if (c === '}' || c === ']') {
            out = out.replace(/,\s*$/, '');
            stack.pop();
            out += c;
            if (!stack.length) return { text: out, cut: false };
            safe();
            continue;
        }
        if (c === ',') { safe(); out += c; continue; }
        out += c;
    }
    // an object inside a list is kept whole or dropped (a fate with half its fields is worse than none);
    // only the outer object may lose its last fields
    const cut = cuts.reverse().find(x => !/\].*\}/.test(x.close));
    if (!cut) return { text: out, cut: true };
    return { text: out.slice(0, cut.len).replace(/[,\s]+$/, '') + [...cut.close].reverse().join(''), cut: true };
}

/** True when a model answer starts a JSON object but never finishes it (it ran out of answer room). */
export function jsonLooksCut(text) {
    const t = stripThinking(text);
    const a = t.indexOf('{');
    return a >= 0 && mendJson(t.slice(a)).cut;
}

function stripThinking(text) {
    let t = String(text ?? '').trim();
    t = t.replace(/<(think|thinking|reasoning)>[\s\S]*?<\/\1>/gi, '').trim();
    // reasoning that leaked into the answer with only its closing tag
    const close = t.search(/<\/(think|thinking|reasoning)>/i);
    if (close >= 0) t = t.slice(t.indexOf('>', close) + 1).trim();
    return t;
}

/** Parse JSON from a model answer: fences, prose around it, think blocks, trailing commas, smart quotes,
 * raw line breaks and quotes inside strings, and an answer cut off before its end. */
export function parseJsonLoose(text) {
    let t = stripThinking(text);
    const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence && fence[1].includes('{')) t = fence[1].trim();
    const a = t.indexOf('{');
    if (a < 0) return null;
    const b = t.lastIndexOf('}');
    if (b > a) try { return JSON.parse(t.slice(a, b + 1)); } catch { /* try repairs */ }
    const tries = [t.slice(a), t.slice(a).replace(/[“”]/g, '"')];
    for (const x of tries) {
        try { return JSON.parse(mendJson(x).text); } catch { /* next */ }
    }
    return null;
}

/** Counts for the spoiler-free home screen. */
export function stats(st, chat) {
    const live = liveSeeds(st, chat);
    const lays = layers(st);
    return {
        planted: live.length,
        paid: live.filter(s => s.status === 'paid').length,
        open: live.filter(s => s.status === 'open').length,
        alive: Object.fromEntries(lays.map(l => [l, alive(st, l).length])),
        locked: Object.fromEntries(lays.map(l => [l, !!lockedFate(st, l)])),
        unrealized: st.fates.filter(f => f.status === 'pruned').length,
        peeked: st.fates.some(f => f.peek > 0) || (st.secretTropes?.peek ?? 0) > 0,
        secrets: activeSecrets(st, chat).length,
        tensions: openTensions(st, chat).length,
        maxHeat: Math.max(0, ...openTensions(st, chat).map(t => t.heat)),
        revealed: activeSecrets(st, chat).filter(v => v.revealed).length,
    };
}

// ---------------------------------------------------------------- carry a plan into a continued chat (Memory Hub chain)

/**
 * The plan of the previous chapter, continued in a new chat. Message numbers of the old chat
 * mean nothing here, so seeds become chat-less (always on screen), progress carries over as an
 * offset, and old lock/prune positions are kept only for display.
 * @param {object} prev the previous chat's state
 * @param {any[]} prevChat the previous chat's messages (only counted)
 * @param {{chatId:string, groupId?:string|null, from:string}} o
 */
export function carryState(prev, prevChat, o) {
    const st = normalizeState(structuredClone(prev));
    const visibleMain = countVisible(prevChat, st.startedAt) + (Number(st.offset) || 0);
    const visibleArc = countVisible(prevChat, st.arc.startedAt) + (Number(st.arc.offset) || 0);
    st.owner = { chatId: o.chatId, groupId: o.groupId ?? null };
    st.carriedFrom = [...(st.carriedFrom ?? []), o.from];
    st.offset = visibleMain;
    st.startedAt = 0;
    st.arc = { ...st.arc, startedAt: 0, offset: visibleArc };
    st.seeds = st.seeds
        .filter(s => s.status !== 'dropped' && onScreen(prevChat, s))
        .map(s => {
            const paid = s.status === 'paid' && onScreen(prevChat, s.paidBy);
            const up = latestSeedUpdate(prevChat, s);
            return {
                ...s,
                text: up?.text || s.text,
                question: up?.question || s.question,
                updates: [],
                msgId: null, swipeId: 0, carried: true, status: paid ? 'paid' : 'open', paidBy: paid ? { carried: true } : null,
            };
        });
    for (const f of st.fates) {
        if (Number.isInteger(f.lockedAt)) f.lockedAt = 0;
        if (Number.isInteger(f.prunedAt)) { f.prunedIn = o.from; }
    }
    const carry = list => (Array.isArray(list) ? list : []).filter(r => onScreen(prevChat, r)).map(r => ({ ...r, msgId: null, swipeId: 0 }));
    st.secrets = (st.secrets ?? []).map(sec => ({
        ...sec,
        clues: carry(sec.clues),
        learned: carry(sec.learned),
        revealed: sec.revealed && onScreen(prevChat, sec.revealed) ? { msgId: null, swipeId: 0 } : null,
    }));
    st.beatDone = st.beatDone && onScreen(prevChat, st.beatDone) ? { msgId: null, swipeId: 0 } : null;
    st.scanned = [];
    st.lastArchitectAt = -1;
    st.lastScoutAt = -1;
    st.rewind = null;
    st.history.push({ at: 0, event: 'carried', from: o.from });
    return st;
}

// ---------------------------------------------------------------- backfill: seeds from the chat before Ouroboros started

/**
 * Where the backfill stops: the oldest message the live Scout has already read (or the end of the chat).
 */
export function backfillUntil(st, chat) {
    const idx = (st.scanned ?? []).map(k => Number(String(k).split(':')[0])).filter(Number.isInteger);
    return idx.length ? Math.min(...idx) : (chat?.length ?? 0);
}

/**
 * How to read the old part of a chat: Memory Hub summaries where they exist (cheap), raw messages
 * only for what no summary covers. At most `maxParts` raw parts; a very long uncovered stretch is read
 * from its newest end.
 * @param {any[]} chat
 * @param {any} mh chat_metadata.memory_hub (or null)
 * @param {{from?:number, until:number, chatId?:string, summaryChars?:number, chunkChars?:number, maxChunkChars?:number, maxParts?:number}} o
 * @returns {{parts:Array<{kind:'summary', text:string, ranges:Array<[number,number]>}|{kind:'chat', from:number, to:number}>, summaries:number, rawFrom:number, rawTo:number, skipped:number}}
 */
export function backfillPlan(chat, mh, o) {
    const from = Math.max(0, o.from ?? 0);
    const until = Math.min(o.until, chat?.length ?? 0);
    const summaryChars = o.summaryChars ?? 9000;
    const parts = [];
    let covered = from;
    let summaries = 0;
    if (mh && until > from) {
        const lines = [];
        if (from === 0 && String(mh.overview ?? '').trim()) lines.push({ text: `Overview: ${cleanMessage(mh.overview)}`, range: null });
        const mems = (mh.memories ?? []).filter(m => String(m?.text ?? '').trim()).sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
        for (const m of mems) {
            const foreign = !!m.origin?.chat && m.origin.chat !== o.chatId;
            const local = !foreign && Number.isInteger(m.start) && Number.isInteger(m.end) && m.end >= 0;
            if (local && (m.end < from || m.start >= until)) continue;
            if (foreign && from > 0) continue; // earlier chapters were read on the first backfill
            const label = local ? `#${m.start}–${m.end}` : '(earlier chapter)';
            lines.push({ text: `${label} ${m.title ?? ''}: ${cleanMessage(m.text)}`, range: local ? [m.start, Math.min(m.end, until - 1)] : null });
            if (local) covered = Math.max(covered, Math.min(m.end + 1, until));
            summaries++;
        }
        let cur = null;
        for (const l of lines) {
            if (!cur || (cur.text.length + l.text.length > summaryChars && cur.text)) { cur = { kind: 'summary', text: '', ranges: [] }; parts.push(cur); }
            cur.text += (cur.text ? '\n' : '') + l.text;
            if (l.range) cur.ranges.push(l.range);
        }
    }
    // raw messages that no summary covers
    const idx = [];
    for (let i = covered; i < until; i++) if (chat[i] && !chat[i].is_system && cleanMessage(chat[i].mes)) idx.push(i);
    const lens = idx.map(i => cleanMessage(chat[i].mes).length + 20);
    const total = lens.reduce((a, b) => a + b, 0);
    const maxParts = o.maxParts ?? 20;
    const chunkChars = Math.min(o.maxChunkChars ?? 24000, Math.max(o.chunkChars ?? 6000, Math.ceil(total / maxParts)));
    const chunks = [];
    let start = null, size = 0;
    for (let k = 0; k < idx.length; k++) {
        if (start == null) { start = idx[k]; size = 0; }
        size += lens[k];
        if (size >= chunkChars || k === idx.length - 1) { chunks.push({ kind: 'chat', from: start, to: idx[k] }); start = null; }
    }
    const kept = chunks.slice(-maxParts);
    parts.push(...kept);
    return { parts, summaries, rawFrom: kept[0]?.from ?? null, rawTo: kept[kept.length - 1]?.to ?? null, skipped: chunks.length - kept.length };
}

/** "msg" from the model for a backfill part: a message number inside what the part covered, else null. */
export function backfillRef(part, msg, chat) {
    if (msg == null || String(msg).trim() === '') return null; // Number(null) would be 0
    const n = Number(msg);
    if (!Number.isInteger(n) || n < 0 || n >= (chat?.length ?? 0)) return null;
    const inside = part.kind === 'chat' ? n >= part.from && n <= part.to : part.ranges.some(([a, b]) => n >= a && n <= b);
    return inside ? { msgId: n, swipeId: chat[n]?.swipe_id ?? 0 } : null;
}

// ---------------------------------------------------------------- token budget (v0.6.1): what each call gets to read

const seedOrder = s => (Number.isInteger(s.msgId) ? s.msgId : -1) * 1000 + (Number(String(s.id).slice(1)) || 0);

/**
 * Seeds for the Architect, at most `cap` open ones:
 * 1. always: the player's own and pinned seeds;
 * 2. by worth: tied to a living or locked fate, in focus, from the setup;
 * 3. `rotate` slots for the seeds shown least recently, so every old seed comes round again and the
 *    Architect can tie it to a fate, or mark it stale;
 * 4. the newest fill the rest.
 * Faded (stale) seeds are left out unless a fate uses them. Plus the few newest paid seeds.
 * @returns {{seeds:any[], omittedOpen:number, omittedPaid:number}}
 */
export function seedsForArchitect(st, chat, { cap = 40, rotate = 10, paidCap = 6 } = {}) {
    const live = liveSeeds(st, chat);
    const fateIds = new Set(st.fates.filter(f => f.status === 'alive' || f.status === 'locked').map(f => f.id));
    const linked = s => (s.fates ?? []).some(id => fateIds.has(id));
    const open = live.filter(s => s.status === 'open' && (!s.faded || linked(s)));
    const paid = live.filter(s => s.status === 'paid');
    const focus = new Set(st.focus ?? []);
    const picked = new Set();
    const take = (list, n) => { for (const x of list) { if (picked.size >= n) break; picked.add(x.id); } };
    take(open.filter(x => x.user || x.pinned), cap);
    const rank = x => (linked(x) ? 4 : 0) + (focus.has(x.id) ? 4 : 0) + (x.phase === 'setup' ? 2 : 0);
    const worthy = open.filter(x => !picked.has(x.id) && rank(x) > 0).sort((a, b) => rank(b) - rank(a) || seedOrder(b) - seedOrder(a));
    take(worthy, Math.max(picked.size, cap - rotate));
    const rest = open.filter(x => !picked.has(x.id));
    const newestIds = new Set([...rest].sort((a, b) => seedOrder(b) - seedOrder(a)).slice(0, Math.max(0, cap - picked.size - rotate)).map(x => x.id));
    const dusty = rest.filter(x => !newestIds.has(x.id)).sort((a, b) => (a.lastShown ?? -1) - (b.lastShown ?? -1) || seedOrder(a) - seedOrder(b));
    take(dusty, Math.min(cap, picked.size + rotate));
    take([...rest].sort((a, b) => seedOrder(b) - seedOrder(a)), cap);
    const keepPaid = [...paid].sort((a, b) => seedOrder(b) - seedOrder(a)).slice(0, paidCap);
    for (const x of keepPaid) picked.add(x.id);
    return {
        seeds: live.filter(x => picked.has(x.id)), // story order
        omittedOpen: open.length - open.filter(x => picked.has(x.id)).length,
        omittedPaid: paid.length - keepPaid.length,
    };
}

/**
 * Open seeds (of those shown) that no living or locked fate uses yet: the only ones the Architect is asked
 * to tie this pass. The rest keep their links (applyArchitect only changes the seeds it is given), so a
 * thinking model does not have to go through every seed again on each pass.
 */
export function untiedSeeds(st, seeds) {
    const fateIds = new Set(st.fates.filter(f => f.status === 'alive' || f.status === 'locked').map(f => f.id));
    return seeds.filter(s => s.status === 'open' && !(s.fates ?? []).some(id => fateIds.has(id))).map(s => s.id);
}

/** Remember which seeds the Architect was shown on this pass (for the rotation). */
export function markShown(st, seeds) {
    st.passes = (Number(st.passes) || 0) + 1;
    const ids = new Set(seeds.map(x => x.id));
    for (const x of st.seeds) if (ids.has(x.id)) x.lastShown = st.passes;
}

/**
 * Open seeds the Scout checks new ones, updates and payoffs against (at most `cap`):
 * 1. player's own and pinned;
 * 2. current focus seeds (what the writer was just told to touch);
 * 3. seeds linked to a locked fate, or setup seeds tied to a living fate (so climax payoffs are never invisible);
 * 4. the newest open seeds fill the rest.
 */
export function seedsForScout(st, chat, cap = 30) {
    const open = liveSeeds(st, chat).filter(s => s.status === 'open' && !s.faded);
    const focus = new Set(st.focus ?? []);
    const lockedIds = new Set(st.fates.filter(f => f.status === 'locked').map(f => f.id));
    const aliveIds = new Set(st.fates.filter(f => f.status === 'alive' || f.status === 'locked').map(f => f.id));
    const lockedOrSetup = s => (s.fates ?? []).some(id => lockedIds.has(id)) || (s.phase === 'setup' && (s.fates ?? []).some(id => aliveIds.has(id)));
    const keep = new Set();
    const take = list => { for (const x of list) { if (keep.size >= cap) break; keep.add(x.id); } };
    take(open.filter(s => s.user || s.pinned));
    take(open.filter(s => !keep.has(s.id) && focus.has(s.id)));
    take(open.filter(s => !keep.has(s.id) && lockedOrSetup(s)).sort((a, b) => seedOrder(b) - seedOrder(a)));
    take(open.filter(s => !keep.has(s.id)).sort((a, b) => seedOrder(b) - seedOrder(a)));
    return open.filter(s => keep.has(s.id));
}

/** Finished acts and earlier cycles: the last few in full, older ones folded into one short line. */
export function pastLines(st, { fullActs = 3, fullCycles = 2 } = {}) {
    const lines = [];
    const cycles = st.past ?? [];
    const oldCycles = cycles.slice(0, Math.max(0, cycles.length - fullCycles));
    if (oldCycles.length) lines.push(`Earlier cycles ${oldCycles.map(p => p.cycle).join(', ')} ended with: ${oldCycles.map(p => str(p.truths.join(' / '), 80)).join(' | ')}`);
    for (const p of cycles.slice(-fullCycles)) lines.push(`Earlier cycle ${p.cycle} ended with: ${p.truths.join(' / ')}`);
    const acts = st.arc?.summaries ?? [];
    const oldActs = acts.slice(0, Math.max(0, acts.length - fullActs));
    if (oldActs.length) lines.push(`Acts ${oldActs[0].index}–${oldActs[oldActs.length - 1].index} (finished, in short): ${oldActs.map(a => str(a.summary, 80)).join(' | ')}`);
    for (const a of acts.slice(-fullActs)) lines.push(`Act ${a.index} (finished): ${a.summary}`);
    return lines;
}

// ---------------------------------------------------------------- tensions (v0.7): two wants that cannot both come true

export const TENSION_KINDS = Object.freeze({
    between: 'ระหว่างคน',
    inner: 'ในใจ',
    society: 'กับสังคม',
    clock: 'เวลา/ทางเลือก',
});
/** Quiet bot replies in a row (no new seed, no tension moved) before the Architect is asked to push. */
export const STALL_AFTER = 4;
export const MAX_OPEN_TENSIONS = 4;

/**
 * A tension: { id: 'T1', sides: [name, name?], kind, wants: [a, b], why, stakes, heat: 1–5, next,
 *              status: 'open'|'resolved', from: 'card'|'invented'|'user', peek,
 *              shifts: [{delta, msgId, swipeId}] }
 * heat is the Architect's last value; shifts are the Scout's +1/−1 since then, tied to replies like seeds.
 */
export function normTension(x) {
    return {
        id: String(x?.id ?? ''),
        sides: strList(x?.sides, 2),
        kind: TENSION_KINDS[x?.kind] ? x.kind : 'between',
        wants: strList(x?.wants, 2),
        why: str(x?.why, 300),
        stakes: str(x?.stakes, 200),
        heat: clamp(Math.round(Number(x?.heat) || 2), 1, 5),
        next: str(x?.next, 300),
        status: x?.status === 'resolved' ? 'resolved' : 'open',
        from: ['card', 'invented', 'user'].includes(x?.from) ? x.from : 'invented',
        peek: Number(x?.peek) || 0,
        shifts: Array.isArray(x?.shifts) ? x.shifts : [],
    };
}

/** A tension as it stands on screen: heat with the Scout's on-screen shifts. */
export function tensionView(chat, t) {
    const n = normTension(t);
    const shift = n.shifts.filter(x => onScreen(chat, x)).reduce((a, x) => a + (Number(x.delta) || 0), 0);
    return { ...n, heat: clamp(n.heat + shift, 1, 5) };
}
export const openTensions = (st, chat) => (st.tensions ?? []).map(t => tensionView(chat, t)).filter(t => t.status === 'open');

/** Merge the Architect's tensions: known ids are updated (its heat replaces the Scout's shifts), new ones take the next id. */
export function mergeTensions(st, list) {
    const cur = (Array.isArray(st.tensions) ? st.tensions : []).map(normTension);
    for (const raw of Array.isArray(list) ? list : []) {
        if (!raw || typeof raw !== 'object') continue;
        const t = raw.id && cur.find(x => x.id === String(raw.id));
        if (t) {
            for (const k of ['why', 'stakes', 'next']) if (raw[k] !== undefined) t[k] = str(raw[k], k === 'stakes' ? 200 : 300);
            if (raw.sides) t.sides = strList(raw.sides, 2);
            if (raw.wants) t.wants = strList(raw.wants, 2);
            if (TENSION_KINDS[raw.kind]) t.kind = raw.kind;
            if (Number.isFinite(Number(raw.heat))) { t.heat = clamp(Math.round(Number(raw.heat)), 1, 5); t.shifts = []; }
            if (raw.status === 'resolved') t.status = 'resolved';
            continue;
        }
        if (!strList(raw.sides, 2).length || !str(raw.why, 300)) continue;
        if (cur.some(x => normText(x.why) === normText(raw.why))) continue; // the same tension sent again without its id
        if (cur.filter(x => x.status === 'open').length >= MAX_OPEN_TENSIONS) continue;
        const n = Math.max(0, ...cur.map(x => Number(String(x.id).replace(/^T/, '')) || 0)) + 1;
        cur.push(normTension({ ...raw, id: 'T' + n, shifts: [] }));
    }
    st.tensions = cur;
    return cur;
}

/** Apply the Scout's "tension" report ([{n, change: 'hotter'|'cooler'}]) for one reply. Returns how many moved. */
export function applyScoutTensions(st, chat, out, live, ref) {
    if (!live?.length || !ref || !Number.isInteger(ref.msgId)) return 0;
    let moved = 0;
    const seen = new Set();
    for (const r of Array.isArray(out?.tension) ? out.tension : []) {
        const v = live[Number(r?.n) - 1];
        const t = v && (st.tensions ?? []).find(x => x.id === v.id);
        const delta = r?.change === 'hotter' ? 1 : r?.change === 'cooler' ? -1 : 0;
        if (!t || !delta || seen.has(t.id)) continue; // one move per tension per reply
        seen.add(t.id);
        t.shifts = [...(Array.isArray(t.shifts) ? t.shifts : []), { delta, msgId: ref.msgId, swipeId: ref.swipeId ?? 0 }].slice(-12);
        moved++;
    }
    return moved;
}

const TENSION_PHASE = {
    setup: 'Let the tensions surface in small ways; nothing has to break yet.',
    rising: 'Turn up the heat: each tension costs a little more than last time.',
    midpoint: 'A tension takes a turn that changes how someone sees it.',
    crisis: 'Let the tensions tangle: easing one should worsen another.',
    climax: 'Tensions come to a head; people must choose.',
    resolution: 'Show what each tension cost and what changed.',
};

/** Tensions for the writer: the ones whose sides are on stage (or involve the player), hottest first, at most two. */
export function tensionLines(st, chat, prog, player = '') {
    const open = openTensions(st, chat);
    if (!open.length) return '';
    const stage = onStageNames(chat, open.flatMap(t => t.sides)).map(n => n.toLowerCase());
    const isPlayer = n => !!player && sameNameLoose(n, player);
    const on = open
        .filter(t => t.sides.some(n => isPlayer(n) || stage.some(x => sameNameLoose(x, n))))
        .sort((a, b) => b.heat - a.heat)
        .slice(0, 2);
    if (!on.length) return '';
    const line = t => {
        const who = t.kind === 'inner' ? `${t.sides[0]} is torn` : t.sides.join(' vs ');
        const wants = t.wants.length ? `: ${t.wants.join(' / ')}` : '';
        return `- ${who}${wants} (${t.why}) · heat ${t.heat}/5${t.next ? ` · next: ${t.next}` : ''}`;
    };
    return `Tensions in play (show them in small moments, subtext and costly choices; the world and other characters push, but never decide what the player's character feels or chooses). ${TENSION_PHASE[prog.phase] ?? ''}\n${on.map(line).join('\n')}`;
}
