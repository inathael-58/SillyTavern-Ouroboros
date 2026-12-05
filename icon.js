// Ouroboros — the snake that eats its tail.
// One drawing, two uses: the 24×24 mark (launcher, wand menu, settings, panel) and the head that
// closes the story ring on the home tab. Everything is filled with currentColor, so it takes the
// colour of whatever it sits in and works on every theme.
//
// The snake lies on a circle. It faces clockwise: the head is at the top, the body runs back
// counter-clockwise all the way round and thins to a tail that ends between the jaws.

const rad = d => (d * Math.PI) / 180;
const f = n => +n.toFixed(2);

/**
 * The head as an SVG path (with the eye as a hole: use fill-rule="evenodd").
 * Drawn in "snake units" along the ring: u forward along the circle, v away from its centre,
 * so the head bends with the body instead of sticking out as a straight shape.
 * @param {{cx:number, cy:number, r:number, at:number, k?:number}} o
 *   r = radius of the body's centre line · at = angle (degrees, 0 = right, -90 = top) of the head's
 *   centre · k = size of one snake unit (the body is 3.4 units thick at the neck)
 */
export function headPath({ cx, cy, r, at, k = 1 }) {
    const P = (u, v) => {
        const th = rad(at) + (u * k) / r;
        return `${f(cx + (r + v * k) * Math.cos(th))} ${f(cy + (r + v * k) * Math.sin(th))}`;
    };
    const head = [
        `M${P(-4.6, 1.7)}`,
        `C${P(-3.0, 1.9)} ${P(-1.6, 2.5)} ${P(0.2, 2.45)}`, // crown
        `C${P(1.8, 2.4)} ${P(3.4, 1.95)} ${P(3.65, 1.05)}`, // rounded snout to the upper jaw
        `L${P(1.0, 0.2)}`, // into the mouth
        `L${P(3.15, -1.25)}`, // lower jaw
        `C${P(2.4, -1.95)} ${P(0.6, -2.15)} ${P(-1.0, -1.95)}`, // chin
        `C${P(-2.4, -1.75)} ${P(-3.4, -1.7)} ${P(-4.6, -1.7)}Z`,
    ].join('');
    const [ex, ey] = P(0.9, 1.3).split(' ').map(Number);
    const er = f(0.6 * k);
    return `${head}M${f(ex + er)} ${ey}a${er} ${er} 0 1 0 ${-2 * er} 0a${er} ${er} 0 1 0 ${2 * er} 0Z`;
}

/** Angle (degrees) the mouth sits at, ahead of the head's centre, for a ring of radius r. */
export const mouthAhead = (r, k = 1) => ((1.0 * k) / r) * (180 / Math.PI);

// ---------------------------------------------------------------- the 24×24 mark

const C = 12, R = 7.7, HEAD_AT = -98, NECK = -113, SPAN = 333;
/** Body thickness from the neck (t = 0) to the tail tip (t = 1): full for half the way, then it thins. */
const widthAt = t => { const s = Math.max(0, (t - 0.5) / 0.5); return 3.4 - 2.3 * (s * s * (3 - 2 * s)); };

function bodyPath() {
    const pt = (r, th) => `${f(C + r * Math.cos(rad(th)))} ${f(C + r * Math.sin(rad(th)))}`;
    const N = 64, outer = [], inner = [];
    for (let i = 0; i <= N; i++) {
        const t = i / N, th = NECK - SPAN * t, w = widthAt(t);
        outer.push(pt(R + w / 2, th));
        inner.push(pt(R - w / 2, th));
    }
    return `M${outer.join('L')}Q${pt(R + 0.2, NECK - SPAN - 1)} ${pt(R, NECK - SPAN - 1.2)}L${inner.reverse().join('L')}Z`;
}

const MARK_INNER = `<path d="${bodyPath()}"/><path fill-rule="evenodd" d="${headPath({ cx: C, cy: C, r: R, at: HEAD_AT })}"/>`;

/** The mark as inline SVG, 1em square, coloured by currentColor. */
export function ouroMark(cls = '') {
    return `<svg class="ouro-mark${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true" focusable="false">${MARK_INNER}</svg>`;
}
