/**
 * author thebadlorax
 * github: https://github.com/thebadlorax
 * copyright 2026
*/

import { vec } from "./vector.js"
import { Collision } from "./shapes.js";

export const getSquareAsVertices = (pos, size, angle) => {
    const half = size / 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    const localVertices = [
        vec.two(-half, -half),
        vec.two(half,  -half),
        vec.two(half,  half),
        vec.two(-half, half),
    ]
    return localVertices.map(v => vec.two(
        pos.x + (v.x * cos - v.y * sin),
        pos.y + (v.x * sin + v.y * cos)
    ))
}
export class PhysicsShape2D {
    constructor() {
        this.hidden = false;
    }

    getVertices() {}
    draw(ctx) {}
}
export class PhysicsSquare2D extends PhysicsShape2D {
    constructor(pos, size) {
        super();
        this.pos = pos;
        this.size = size;
        this.angle = 0;

        this.vel = vec.two(0, 0);
        this.angularVel = 0;

        this.mass = this.size * this.size;
        this.invMass = 1 / this.mass;
        this.inertia = (this.mass * this.size * this.size) / 6;
        this.invInertia = 1/this.inertia;

        this.extraData = {
            floorCollision: true
        }
    }

    getVertices() { return getSquareAsVertices(this.pos, this.size, this.angle) }

    /*draw(ctx) {
        if(this.hidden) return;
        ctx.save();
        ctx.translate(this.pos.x, this.pos.y);
        ctx.rotate(this.angle);
        ctx.fillStyle = "red";
        const invHalf = -this.size / 2;
        ctx.fillRect(invHalf, invHalf, this.size, this.size);
        ctx.restore();
    } needs to be updated to work w/ new renderer when made */

    update(bounds, simVariables, delta) {
        if(!Number.isFinite(delta)) return;
        // bounds = vec4(x, y, z, w)
        //                     w  h
        this.vel.y += simVariables.GRAVITY * delta;
        this.pos.addIp(this.vel.sMul(delta));
        this.angle += this.angularVel * delta;
        const damping = Math.exp(-simVariables.VEL_DAMPENING * delta);
        
        this.vel.sMulIp(damping);
        this.angularVel *= damping;

        const vertices = this.getVertices();
        vertices.forEach(v => {
            if(v.y >= bounds.w && this.extraData.floorCollision) {
                const overlap = v.y - bounds.w;
                this.pos.y -= overlap;

                const r = v.sub(this.pos);
                const vX = this.vel.x - this.angularVel * r.y;
                const vY = this.vel.y + this.angularVel * r.x;

                if(vY > bounds.y) {
                    const impulseY = -(1 + simVariables.RESTITUTION) * vY / (this.invMass + (r.x * r.x) * this.invInertia);
                    this.vel.y += impulseY * this.invMass;
                    this.angularVel += r.x * impulseY * this.invInertia;
                    this.vel.x *= (1 - simVariables.FRICTION);
                }
            }
            if(v.x <= bounds.x || v.x >= bounds.z) {
                const overlap = v.x <= bounds.x ? v.x : v.x - bounds.z;
                this.pos.x -= overlap;
                this.vel.x = -this.vel.x * simVariables.RESTITUTION;
                this.angularVel *= 0.9;
            }
        })
    }
}

export class PhysicsContext2D {
    static DEFAULT_SIM_VARIABLES = () => {
        return {
            GRAVITY: 1000,
            RESTITUTION: 0.1,
            FRICTION: 0.1,
            VEL_DAMPENING: 1
        }
    }
    constructor(bounds) {
        this.physicsObjects = new Array();
        this.bounds = bounds;

        this.iterations = 10;

        this.simulationVariables = PhysicsContext2D.DEFAULT_SIM_VARIABLES();
    }

    addObject(object) { this.physicsObjects.push(object) }
    addObjects(...objects) { objects.forEach(o => this.addObject(o)) }

    resolveCollision(obj1, obj2, info) {
        const normal = info.axis;

        const percent = 0.8;
        const slop = 0.01;
        const penetration = Math.max(info.overlap - slop, 0);
        const invMassSum = obj1.invMass + obj2.invMass;

        if (invMassSum > 0 && penetration > 0) {
            const magnitude = penetration * percent / invMassSum;
            const correction = vec.two(normal.x * magnitude, normal.y * magnitude);
        
            obj1.pos.xySubIp(correction.x * obj1.invMass, correction.y * obj1.invMass);
            obj2.pos.xyAddIp(correction.x * obj2.invMass, correction.y * obj2.invMass);
        }

        const r1 = vec.two(info.point.x - obj1.pos.x, info.point.y - obj1.pos.y);
        const r2 = vec.two(info.point.x - obj2.pos.x, info.point.y - obj2.pos.y);

        const v1 = vec.two(obj1.vel.x - obj1.angularVel * r1.y, obj1.vel.y + obj1.angularVel * r1.x)
        const v2 = vec.two(obj2.vel.x - obj2.angularVel * r2.y, obj2.vel.y + obj2.angularVel * r2.x)
        const relVel = vec.two(v2.x - v1.x, v2.y - v1.y);

        const velAlongNormal = relVel.x * normal.x + relVel.y * normal.y;
        if(velAlongNormal > 0) return;
        if (Math.abs(velAlongNormal) < 0.5) return;

        const r1CrossN = r1.x * normal.y - r1.y * normal.x;
        const r2CrossN = r2.x * normal.y - r2.y * normal.x;

        const invMassSum2 = obj1.invMass + obj2.invMass + (r1CrossN * r1CrossN) * obj1.invInertia + (r2CrossN * r2CrossN) * obj2.invInertia;
        let j = -(1 + this.simulationVariables.RESTITUTION) * velAlongNormal / invMassSum2;

        obj1.vel.xySubIp(j * normal.x * obj1.invMass, j * normal.y * obj1.invMass);
        obj1.angularVel -= r1CrossN * j * obj1.invInertia;

        obj2.vel.xyAddIp(j * normal.x * obj2.invMass, j * normal.y * obj2.invMass);
        obj2.angularVel += r2CrossN * j * obj2.invInertia;
    }

    step(delta) {
        for (const obj of this.physicsObjects) { obj.update(this.bounds, this.simulationVariables, delta)}
    
        for (let iteration = 0; iteration < this.iterations; iteration++) {
            for (let i = 0; i < this.physicsObjects.length; i++) {
                for (let j = i + 1; j < this.physicsObjects.length; j++) {
                    const a = this.physicsObjects[i];
                    const b = this.physicsObjects[j];
    
                    const info = Collision.SAT(a.pos.x, a.pos.y, b.pos.x, b.pos.y, a.getVertices(), b.getVertices());
                    if (info) this.resolveCollision(a, b, info);
                }
            }
        }
    }
    
    draw(ctx) {
        ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        this.physicsObjects.forEach(o => o.draw(ctx));
    }
}