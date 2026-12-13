/*
 * Ouroboros — calling a model in the background.
 * Each role (Scout, Architect) uses 'main' (SillyTavern's current API) or a Connection Manager
 * profile id. If the profile is gone, it falls back to 'main'.
 */

import { looksLikeRefusal, apiErrorText, jsonLooksCut, splitReasoningLen } from './lib.js';

const ctx = () => SillyTavern.getContext();
const LOG = '[Ouroboros]';

export function profiles() {
    try { return ctx().ConnectionManagerRequestService?.getSupportedProfiles?.() ?? []; } catch { return []; }
}
export function sourceLabel(id) {
    if (!id || id === 'main') return 'API หลักของ ST';
    const p = profiles().find(x => x.id === id);
    return p ? p.name : '(profile ที่ถูกลบไปแล้ว)';
}
function resolve(id) {
    if (!id || id === 'main') return 'main';
    return profiles().some(p => p.id === id) ? id : 'main';
}

// ---------------------------------------------------------------- usage today (this device)

const USAGE_KEY = 'ouroboros_usage';
const today = () => new Date().toLocaleDateString('sv'); // YYYY-MM-DD, local time
/** @returns {{date:string, roles:Record<string,{calls:number, fails:number, inChars:number, outChars:number, reasoningChars?:number, last?:{at:number, ms:number, inChars:number, outChars:number, reasoningChars:number, reasoningSeen:boolean, label:string, backup:boolean}}>}} */
export function usageToday() {
    try {
        const u = JSON.parse(localStorage.getItem(USAGE_KEY) ?? 'null');
        if (u && u.date === today() && u.roles) return u;
    } catch { /* ignore */ }
    return { date: today(), roles: {} };
}
function countUsage(role, inChars, outChars, failed, reasoningChars = 0, last = null) {
    const u = usageToday();
    const r = u.roles[role] ??= { calls: 0, fails: 0, inChars: 0, outChars: 0, reasoningChars: 0 };
    r.calls++;
    if (failed) r.fails++;
    r.inChars += inChars;
    r.outChars += outChars;
    r.reasoningChars = (r.reasoningChars ?? 0) + reasoningChars;
    if (!failed && last) r.last = last;
    try { localStorage.setItem(USAGE_KEY, JSON.stringify(u)); } catch { /* ignore */ }
}

// a call that ran out of time is not asked again on the same API: a thinking model that took this long
// will take as long again, and the provider bills it a second time
const timedOut = ms => Object.assign(new Error(`ไม่ตอบภายใน ${ms / 1000} วินาที`), { timeout: true, skip: true });

async function callOne(src, messages, maxTokens, timeoutMs, signal) {
    const c = ctx();
    if (signal?.aborted) throw new Error('หยุดแล้ว');
    if (src === 'main') {
        let timer;
        const timeout = new Promise((_, rej) => { timer = setTimeout(() => rej(timedOut(timeoutMs)), timeoutMs); });
        const stop = new Promise((_, rej) => signal?.addEventListener('abort', () => rej(new Error('หยุดแล้ว')), { once: true }));
        try {
            const text = await Promise.race([c.generateRaw({ prompt: structuredClone(messages), responseLength: maxTokens }), timeout, stop]);
            return { text: String(text ?? ''), reasoning: '', reasoningSeen: false };
        } finally { clearTimeout(timer); }
    }
    const svc = c.ConnectionManagerRequestService;
    if (!svc) throw new Error('Connection Manager ไม่พร้อมใช้งาน');
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeoutMs);
    signal?.addEventListener('abort', () => ac.abort(), { once: true });
    try {
        const res = await svc.sendRequest(src, structuredClone(messages), maxTokens, { stream: false, signal: ac.signal, extractData: true, includePreset: true });
        if (typeof res === 'string') return { text: res, reasoning: '', reasoningSeen: false };
        return { text: String(res?.content ?? ''), reasoning: String(res?.reasoning ?? ''), reasoningSeen: true };
    } catch (e) {
        if (signal?.aborted) throw new Error('หยุดแล้ว');
        if (ac.signal.aborted) throw timedOut(timeoutMs);
        throw e;
    } finally { clearTimeout(timer); }
}

/**
 * Ask the model. `accept(out)` returns the parsed value or throws when the answer is unusable.
 * The main API gets two tries; a refusal or an empty answer skips straight to the backup (if one is set),
 * which gets two tries of its own.
 * @template T
 * `onTry` hears which API each attempt goes to, before the call is made, so the user can see it while it runs.
 * @param {{role?:string, source:string, backup?:string, system:string, user:string, maxTokens:number, timeoutSec:number, accept:(out:string)=>T, signal?:AbortSignal, onTry?:(t:{label:string, backup:boolean, attempt:number})=>void}} o
 * @returns {Promise<{value:T, label:string, ms:number, usedBackup:boolean, inChars:number, outChars:number, reasoningChars:number, reasoningSeen:boolean}>}
 */
export async function ask({ role = 'other', source, backup = '', system, user, maxTokens, timeoutSec, accept, signal, onTry }) {
    const main = resolve(source);
    const chain = [main];
    if (backup && backup !== 'none') {
        const b = resolve(backup);
        if (b !== main) chain.push(b);
    }
    const messages = [{ role: 'system', content: system }, { role: 'user', content: user }];
    const inChars = system.length + user.length;
    const errors = [];
    for (const [i, src] of chain.entries()) {
        const label = sourceLabel(src);
        let budget = maxTokens;
        for (let attempt = 0; attempt < 2; attempt++) {
            const t0 = Date.now();
            let out = '';
            let reasoning = '';
            try { onTry?.({ label, backup: i > 0, attempt: attempt + 1 }); } catch { /* display only */ }
            try {
                const got = await callOne(src, messages, budget, timeoutSec * 1000, signal);
                out = got.text;
                reasoning = got.reasoning;
                if (!out.trim() && got.reasoning.trim()) {
                    // a thinking model spent the whole answer budget on its reasoning: same API, three times the room
                    budget = Math.min(budget * 3, 16000);
                    throw new Error(`โมเดลคิดจนหมดโควต้าคำตอบ (ลองใหม่ด้วย ${budget} token) · ถ้าเป็นบ่อย เพิ่ม "คำตอบสูงสุด" ในหน้าตั้งค่า`);
                }
                if (!out.trim()) throw Object.assign(new Error('ได้คำตอบว่าง (โควต้าหมด โดน filter หรือโมเดลคิดจนหมดโควต้าคำตอบ ถ้าเป็นโมเดลที่คิดก่อนตอบ ลองเพิ่ม "คำตอบสูงสุด" ในหน้าตั้งค่า)'), { skip: true });
                if (looksLikeRefusal(out)) throw Object.assign(new Error('โมเดลปฏิเสธ (กำแพงศีลธรรมของโมเดล)'), { skip: true });
                let value;
                try { value = accept(out); } catch (bad) {
                    if (!jsonLooksCut(out) || budget >= 16000) throw bad;
                    // the answer ran out of room before its JSON closed: same API, twice the room
                    budget = Math.min(budget * 2, 16000);
                    throw new Error(`คำตอบยาวจนถูกตัดกลาง (ลองใหม่ด้วย ${budget} token) · ถ้าเป็นบ่อย เพิ่ม "คำตอบสูงสุด" ในหน้าตั้งค่า`);
                }
                const { reasoningChars, answerChars, inlineReasoning } = splitReasoningLen(out, reasoning);
                const reasoningSeen = !!(got.reasoningSeen || inlineReasoning || reasoningChars > 0);
                const ms = Date.now() - t0;
                const last = { at: Date.now(), ms, inChars, outChars: answerChars, reasoningChars, reasoningSeen, label, backup: i > 0 };
                countUsage(role, inChars, answerChars, false, reasoningChars, last);
                return { value, label, ms, usedBackup: i > 0, inChars, outChars: answerChars, reasoningChars, reasoningSeen };
            } catch (e) {
                const { reasoningChars, answerChars } = splitReasoningLen(out, reasoning);
                countUsage(role, inChars, answerChars, true, reasoningChars);
                if (signal?.aborted) throw new Error('หยุดแล้ว');
                console.warn(LOG, `${label} attempt ${attempt + 1} failed`, e, out ? `answer (${out.length} chars): ${out.slice(0, 300)} … ${out.slice(-200)}` : '');
                if (attempt === 1 || e.timeout || (e.skip && chain.length > i + 1)) { errors.push(`${label}: ${apiErrorText(e)}`); break; }
            }
        }
    }
    throw new Error(errors.join(' · '));
}
