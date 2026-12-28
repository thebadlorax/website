/**
 * author thebadlorax
 * github: https://github.com/thebadlorax
 * copyright 2026
*/

import { Vector } from "./vector.js";
import { rangedRandom } from "./utils.js";

export class Shape2D {
    constructor(pos) {
        this.pos = pos;
    }

    collides(other) { throw new Error("faulty collision impl on a Shape2D object") } // handle collision with any other Shape2D
}

export class Rect2D extends Shape2D {
    constructor(pos, w, h) {
        super(pos); this.w = w; this.h = h;
    }

    collides(other) {
        if(other instanceof Rect2D) { return Maths.rectRect(this.pos.x, this.pos.y, this.w, this.h, other.pos.x, other.pos.y, other.w, other.h) }
        else if(other instanceof Circle2D) { return Maths.circleRect(other.pos.x, other.pos.y, other.r, this.pos.x, this.pos.y, this.w, this.h) }
        else { throw new Error("no impl found for a Rect2D -> Shape2D collision") }
    }
}

export const getRandomPointInRect = (rect) => { return Vector.two(rangedRandom(rect.pos.x, rect.pos.x+rect.w).toFixed(2), rangedRandom(rect.pos.y, rect.pos.y+rect.h).toFixed(2)) } // assumes that position and w/h use same number format

export class Circle2D extends Shape2D {
    constructor(pos, r) {
        super(pos); this.r = r;
    }

    collides(other) {
        if(other instanceof Rect2D) { return Maths.circleRect(this.pos.x, this.pos.y, this.r, other.pos.x, other.pos.y, other.w, other.h) }
        else if(other instanceof Circle2D) { return Maths.circleCircle(other.pos.x, other.pos.y, other.r, this.pos.x, this.pos.y, this.r) }
        else { throw new Error("no impl found for a Circle2D -> Shape2D collision") }
    }
}

export class Collision {
    static rectRect(x1, y1, w1, h1, x2, y2, w2, h2) {
        if (x1 + w1 <= x2 || x2 + w2 <= x1) return false;
        if (y1 + h1 <= y2 || y2 + h2 <= y1) return false;
        return true;
    };
    
    static rectRectOverlap(x1, y1, w1, h1, x2, y2, w2, h2) {
        const left   = Math.max(x1, x2);
        const top    = Math.max(y1, y2);
        const right  = Math.min(x1 + w1, x2 + w2);
        const bottom = Math.min(y1 + h1, y2 + h2);

        const width  = right - left;
        const height = bottom - top;

        if (width <= 0 || height <= 0) { return null; }
    
        return {
            x: left,
            y: top,
            w: width,
            h: height
        };
    };

    static circleCircle(x1, y1, r1, x2, y2, r2) {
        const dx = x1 - x2;
        const dy = y1 - y2;
        const distance = Math.hypot(dx, dy);
        
        return distance <= r1 + r2;
    };

    static circleCircleIntersectionPoints(x1, y1, r1, x2, y2, r2) {
        const dx = x2 - x1;
        const dy = y2 - y1;
        const d = Math.hypot(dx, dy);
    
        // too far apart, one inside the other, or identical
        if (d > r1 + r2 || d < Math.abs(r1 - r2) || d === 0) {
            return []; 
        }
    
        const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
        const h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
    
        // midpoint of the chord connecting the intersection points
        const mx = x1 + a * (dx / d);
        const my = y1 + a * (dy / d);

        return [
            { x: mx + h * (dy / d), y: my - h * (dx / d) },
            { x: mx - h * (dy / d), y: my + h * (dx / d) }
        ];
    };
    
    static circleRect(x1, y1, r, x2, y2, w, h) {
        const closestX = Math.max(x2, Math.min(x1, x2 + w));
        const closestY = Math.max(y2, Math.min(y1, y2 + h));
    
        const distanceX = x1 - closestX;
        const distanceY = y1 - closestY;
    
        const distanceSquared = (distanceX * distanceX) + (distanceY * distanceY);
        return distanceSquared <= (r * r);
    }

    static SAT(x1, y1, x2, y2, verts1, verts2) {
        const getAxes = (verts) => {
            const axes = [];
            for (let i = 0; i < verts.length; i++) {
                const p1 = verts[i];
                const p2 = verts[(i + 1) % verts.length];

                const edge = { x: p2.x - p1.x, y: p2.y - p1.y };
                const normal = { x: -edge.y, y: edge.x };
                const len = Math.hypot(normal.x, normal.y);
    
                axes.push({ x: normal.x / len, y: normal.y / len });
            }
    
            return axes;
        };
    
        const project = (verts, axis) => {
            let min = Infinity;
            let max = -Infinity;
    
            for (const v of verts) {
                const dot = v.x * axis.x + v.y * axis.y;
    
                min = Math.min(min, dot);
                max = Math.max(max, dot);
            }
    
            return { min, max };
        };
    
        const axes = [...getAxes(verts1), ...getAxes(verts2)];
    
        let minOverlap = Infinity;
        let collisionAxis = null;

        for (const axis of axes) {
            const proj1 = project(verts1, axis);
            const proj2 = project(verts2, axis);

            const overlap = Math.min(proj1.max, proj2.max) - Math.max(proj1.min, proj2.min);

            if (overlap <= 0) return null;

            if (overlap < minOverlap) {
                minOverlap = overlap;
                collisionAxis = { x: axis.x, y: axis.y };
            }
        }

        if (!collisionAxis || !Number.isFinite(minOverlap)) return null;
    
        const dir = { x: x2 - x1, y: y2 - y1 };
    
        if (dir.x * collisionAxis.x + dir.y * collisionAxis.y < 0) {
            collisionAxis.x *= -1; collisionAxis.y *= -1;
        }
    
        const center = { x: (x1 + x2) * 0.5, y: (y1 + y2) * 0.5 };
    
        let contactPoint = null;
        let bestDist = Infinity;
    
        for (const v of [...verts1, ...verts2]) {
            const dx = v.x - center.x;
            const dy = v.y - center.y;
    
            const d = dx * dx + dy * dy;
    
            if (d < bestDist) {
                bestDist = d; contactPoint = v;
            }
        }
    
        return {
            axis: collisionAxis,
            overlap: minOverlap,
            point: contactPoint
        };
    }
}