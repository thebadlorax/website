/**
 * author thebadlorax
 * github: https://github.com/thebadlorax
 * copyright 2026
*/

import { BrainfuckProgram } from "../brainfuck/brainfuck.js";
import { Vector } from "../maths.js";

class BrainfuckProgramSteppable extends BrainfuckProgram {
    constructor(prog) {
        super(prog);
        this.inst_pointer = 0; this.data_pointer = 0;
        this.log = [];
    }

    step(times=1) {
        for(let i = 0; i < times; i++) {
            if(this.inst_pointer >= this.prog.length) break;
            this.execute(this.prog[this.inst_pointer]);
        }
    }

    run(max_cycles=BrainfuckProgram.MAXIMUM_CYCLES) {
        let cycles = 0;
        while(this.inst_pointer < this.prog.length) {
            this.execute(this.prog[this.inst_pointer]);
            cycles++;
            if(cycles > max_cycles) {
                console.warn("max cycles hit")
                break;
            }
        }
    }

    changeProgram(n) {
        this.inst_pointer = 0;
        this.prog = BrainfuckProgram.formatProgramString(n);
        this.loops = BrainfuckProgram.findLoops(this.prog);
    }

    execute(command) {
        switch(command) {
            case ">": { this.data_pointer++; if(this.data_pointer > BrainfuckProgram.BYTES_LENGTH-1) this.data_pointer = 0; break; }
            case "<": { this.data_pointer--; if(this.data_pointer < 0) this.data_pointer = BrainfuckProgram.BYTES_LENGTH-1; break; }
            case "+": { this.bytes[this.data_pointer]++; break; }
            case "-": { this.bytes[this.data_pointer]--; break; }
            case ".": { console.log(this.bytes[this.data_pointer]); this.log.push(this.bytes[this.data_pointer]); break; }
            case ",": {
                const input = Number(prompt("it's asking you for a number from 0 to 255"));
                if(input < 0 || input > 255) { console.error(`number given (${input}) is not proper uint8 :(`); break };
                this.bytes[this.data_pointer] = input;
                break;
            }
            case "[": {
                if(this.bytes[this.data_pointer] == 0) this.inst_pointer = this.loops.get(this.inst_pointer);
                break;
            }
            case "]": {
                if(this.bytes[this.data_pointer] !== 0) this.inst_pointer = this.loops.get(this.inst_pointer);
                break;
            }
        };
        this.inst_pointer++;
    }
};

class Engine {
    constructor(ctx) {
        this.ctx = ctx;

        this.bf = new BrainfuckProgramSteppable(`+++>`);
        this.renderAsAscii = false;

        this.mousePos = Vector.two(0, 0)
    }

    init() {
        window.addEventListener("resize", () => this.resize());
        window.addEventListener("mousemove", (e) => this.mousePos.xySetIp(e.clientX, e.clientY));
        window.addEventListener("mousedown", () => this.onClick());
        window.addEventListener("mouseup", () => this.onRelease());

        window.addEventListener("keydown", (e) => {
            switch(e.key) {
                case "d":
                case ">":
                case "ArrowRight": {
                    this.bf.execute(">"); break;
                }
                case "<":
                case "a":
                case "ArrowLeft": {
                    this.bf.execute("<"); break;
                }
                case "+":
                case "w":
                case "ArrowUp": {
                    this.bf.execute("+"); break;
                }
                case "-":
                case "s":
                case "ArrowDown": {
                    this.bf.execute("-"); break;
                }
                case ".": {
                    this.bf.execute("."); break;
                }
                case ",": {
                    this.bf.execute(","); break;
                }
                case "u": {
                    let p = prompt("run program:"); if(!p) break;
                    let max_cycles = null;
                    if(p[0] == "c") {
                        this.bf = new BrainfuckProgramSteppable(this.bf.prog.join(""));
                        p = p.slice(1);
                    }
                    if(p[0] == "l") {
                        const match = p.match(/l*(\d+)/);
                        const num = match ? Number(match[1]) : null;
                        max_cycles = num;
                        p = p.slice(1);
                    }

                    this.bf.changeProgram(p);
                    this.bf.run(max_cycles ?? BrainfuckProgram.MAXIMUM_CYCLES);
                    break;
                }
                case "c": {
                    this.bf = new BrainfuckProgramSteppable(this.bf.prog.join(""));
                    break;
                }
                case "h": {
                    window.open(`/mini/brainfuck/help.txt`, '_blank', 'noopener,noreferrer');
                    break;
                }
                case "j": {
                    try {
                        const i = Number(prompt("location to jump to:"));
                        if(i < 0 || i > BrainfuckProgram.BYTES_LENGTH) {
                            console.warn("out of bounds jump");
                            break;
                        }
                        this.bf.data_pointer = i;
                    } catch {
                        console.warn("invaid location provided to jump to")
                    }; break;
                }
            }
        })
    }
    tick(elapsed) {
        if(this._previousElapsed === null) {
            this._previousElapsed = elapsed;
            window.requestAnimationFrame(this.tick.bind(this));
            return;
        }
    
        const delta = Math.min(
            (elapsed - this._previousElapsed) / 1000,
            0.12
        );
    
        this._previousElapsed = elapsed;
    
        if(!(delta > 0)) {
            window.requestAnimationFrame(this.tick.bind(this));
            return;
        }

        this.update(delta);
        this.render();

        window.requestAnimationFrame(this.tick.bind(this));
    }

    onClick() {
        const mousePos = this.mousePos; const width = this.ctx.canvas.width; const height = this.ctx.canvas.height; const box_size = width/8;
        if(mousePos.x >= width*0.02 && mousePos.x <= width*0.02 + (box_size*0.7)) {
            if(mousePos.y >= height-box_size*0.8 && mousePos.y <= height-box_size*0.8 + (box_size*0.7)) { 
                this.renderAsAscii = !this.renderAsAscii;
            }
        }
    }
    onRelease() {}
    update(delta) {
        const mousePos = this.mousePos; const width = this.ctx.canvas.width; const height = this.ctx.canvas.height; const box_size = width/8;

        document.body.style.cursor = "default";
        if(mousePos.x >= width*0.02 && mousePos.x <= width*0.02 + (box_size*0.7)) {
            if(mousePos.y >= height-box_size*0.8 && mousePos.y <= height-box_size*0.8 + (box_size*0.7)) { 
                document.body.style.cursor = "pointer";
            }
        }
    }
    render() {
        const ctx = this.ctx; const bf = this.bf;
        const width = ctx.canvas.width; const height = ctx.canvas.height;
        ctx.clearRect(0, 0, width, height);

        if(bf != null) {
            const box_size = width/8;
            const x_off = width*0.05; const y_off = height*0.1;

            for(let i = 0; i < 10; i++) {
                const index = bf.data_pointer+i;
                let val = bf.bytes[index];
                if(index >= BrainfuckProgram.BYTES_LENGTH) break;

                const x = x_off+(i*box_size);
                ctx.strokeStyle = "grey";
                ctx.strokeRect(x, y_off, box_size, box_size);

                if(this.renderAsAscii) val = String.fromCharCode(val);
                ctx.fillStyle = "white";
                ctx.font = `${width*0.02}px Arial`;
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText(val, x+box_size/2, y_off+box_size/2);
                ctx.font = `${width*0.015}px Arial`;
                ctx.fillStyle = "grey";
                ctx.fillText(index, x+box_size/2, y_off-box_size*0.2);
            };

            if(bf.data_pointer != 0) { // draw box behind pointer
                ctx.strokeRect(x_off-box_size, y_off, box_size, box_size);
            }

            ctx.fillStyle = "white";
            ctx.font = `${width*0.04}px Arial`;
            ctx.fillText("^", x_off+(box_size/2), (y_off*1.5)+box_size);

            ctx.fillStyle = this.renderAsAscii ? "green" : "red"; 
            ctx.fillRect(width*0.02, height-box_size*0.8, (box_size*0.7), (box_size*0.7));
            ctx.fillStyle = "black";
            ctx.font = `${width*0.015}px Arial`;
            ctx.fillText("ascii", width*0.02+(box_size*0.35), (height-box_size*0.8)+(box_size*0.35));

            ctx.textAlign = "left";
            ctx.fillStyle = "white";
            ctx.font = `${width*0.02}px Arial`;
            ctx.fillText(`output: ${bf.log.map(n => this.renderAsAscii ? String.fromCharCode(n) : n).join(this.renderAsAscii ? "" : ", ")}`, width*0.02+(box_size), (height-box_size*0.8)+(box_size*0.35));
            ctx.font = `${width*0.02}px Arial`;
            ctx.fillText(`press h for help`, width*0.02, (height-box_size*1));
        }
    }

    resize() {
        this.ctx.canvas.width = window.innerWidth;
        this.ctx.canvas.height = window.innerHeight;
    }
}

const c = document.getElementById("canvas");
c.width = window.innerWidth;
c.height = window.innerHeight;
const engine = new Engine(c.getContext("2d"));
engine.init();
window.requestAnimationFrame(engine.tick.bind(engine));