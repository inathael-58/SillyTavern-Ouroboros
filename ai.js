/*
 * Ouroboros — calling a model in the background.
 * Each role (Scout, Architect) uses 'main' (SillyTavern's current API) or a Connection Manager
 * profile id. If the profile is gone, it falls back to 'main'.
 */

import { looksLikeRefusal, apiErrorText, jsonLooksCut, splitReasoningLen, normEffort, reasoningOverride } from './lib.js';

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
function profileMeta(src) {
    const c = ctx();
    if (src === 'main') {
        const api = c.mainApi;
        if (api && api !== 'openai') return { chat: false, source: '', model: '' };
        const oai = c.chatCompletionSettings;
        const source = String(oai?.chat_completion_source ?? '');
        const model = String(oai?.[`${source}_model`] ?? (source === 'makersuite' ? oai?.google_model : '') ?? '');
        return { chat: true, source, model };
    }
    const p = profiles().find(x => x.id === src);
    if (!p) return { chat: true, source: '', model: '' };
    const map = c.CONNECT_API_MAP?.[p.api];
    if (map && map.selected !== 'openai') return { chat: false, source: '', model: '' };
    return { chat: true, source: String(map?.source ?? ''), model: String(p.model ?? '') };
}

// ---------------------------------------------------------------- usage today (this device)

const USAGE_KEY = 'ouroboros_usage';
const today = () => new Date().toLocaleDateString('sv'); // YYYY-MM-DD, local time
/** @returns {{date:string, roles:Record<string,{calls:number, fails:number, inChars:number, outChars:number, reasoningChars?:number, last?:{at:number, ms:number, inChars:number, outChars:number, reasoningChars:number, reasoningSeen:boolean, label:string, backup:boolean, effort?:string}}>}} */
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

async function callOne(src, messages, maxTokens, timeoutMs, signal, effort = '') {
    const c = ctx();
    if (signal?.aborted) throw new Error('หยุดแล้ว');
    const eff = normEffort(effort);
    const meta = eff ? profileMeta(src) : null;
    const override = meta?.chat ? reasoningOverride(eff, meta) : null;
    if (src === 'main') {
        let timer;
        const timeout = new Promise((_, rej) => { timer = setTimeout(() => rej(timedOut(timeoutMs)), timeoutMs); });
        const stop = new Promise((_, rej) => signal?.addEventListener('abort', () => rej(new Error('หยุดแล้ว')), { once: true }));
        const ev = c.eventTypes?.CHAT_COMPLETION_SETTINGS_READY;
        const es = c.eventSource;
        let applied = false;
        let onSettings = null;
        if (override && ev && es?.on) {
            onSettings = data => {
                if (!data || typeof data !== 'object') return;
                data.include_reasoning = override.include_reasoning;
                if (override.reasoning_effort == null) delete data.reasoning_effort;
                else data.reasoning_effort = override.reasoning_effort;
                applied = true;
                (es.removeListener ?? es.off)?.call(es, ev, onSettings);
                onSettings = null;
            };
            es.on(ev, onSettings);
        }
        try {
            const text = await Promise.race([c.generateRaw({ prompt: structuredClone(messages), responseLength: maxTokens }), timeout, stop]);
            return { text: String(text ?? ''), reasoning: '', reasoningSeen: false, effortApplied: applied };
        } finally {
            clearTimeout(timer);
            if (onSettings) (es.removeListener ?? es.off)?.call(es, ev, onSettings);
        }
    }
    const svc = c.ConnectionManagerRequestService;
    if (!svc) throw new Error('Connection Manager ไม่พร้อมใช้งาน');
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeoutMs);
    signal?.addEventListener('abort', () => ac.abort(), { once: true });
    try {
        const opts = { stream: false, signal: ac.signal, extractData: true, includePreset: true };
        const res = override
            ? await svc.sendRequest(src, structuredClone(messages), maxTokens, opts, override)
            : await svc.sendRequest(src, structuredClone(messages), maxTokens, opts);
        if (typeof res === 'string') return { text: res, reasoning: '', reasoningSeen: false, effortApplied: !!override };
        return { text: String(res?.content ?? ''), reasoning: String(res?.reasoning ?? ''), reasoningSeen: true, effortApplied: !!override };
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
 * @param {{role?:string, source:string, backup?:string, effort?:string, system:string, user:string, maxTokens:number, timeoutSec:number, accept:(out:string)=>T, signal?:AbortSignal, onTry?:(t:{label:string, backup:boolean, attempt:number})=>void}} o
 * @returns {Promise<{value:T, label:string, ms:number, usedBackup:boolean, inChars:number, outChars:number, reasoningChars:number, reasoningSeen:boolean, effort?:string}>}
 */
export async function ask({ role = 'other', source, backup = '', effort = '', system, user, maxTokens, timeoutSec, accept, signal, onTry }) {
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
                const got = await callOne(src, messages, budget, timeoutSec * 1000, signal, effort);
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
                const appliedEffort = got.effortApplied ? normEffort(effort) : '';
                const last = { at: Date.now(), ms, inChars, outChars: answerChars, reasoningChars, reasoningSeen, label, backup: i > 0, ...(appliedEffort ? { effort: appliedEffort } : {}) };
                countUsage(role, inChars, answerChars, false, reasoningChars, last);
                return { value, label, ms, usedBackup: i > 0, inChars, outChars: answerChars, reasoningChars, reasoningSeen, ...(appliedEffort ? { effort: appliedEffort } : {}) };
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
