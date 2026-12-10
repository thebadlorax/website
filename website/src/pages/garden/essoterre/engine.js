/**
 * author thebadlorax
 * github: https://github.com/thebadlorax
 * copyright 2026
*/

import { vec } from "../math/vector.js";
import { Loader } from "../../mini/mini-common.js";
import { Keyboard } from "../utils/keyboard.js";

const imgWhiteToHex = (ctx, width, height, hexColor, tolerance = 30) => {
    const cleanHex = hexColor.replace('#', '');
    const targetR = parseInt(cleanHex.substring(0, 2), 16);
    const targetG = parseInt(cleanHex.substring(2, 4), 16);
    const targetB = parseInt(cleanHex.substring(4, 6), 16);
  
    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;
  
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
  
      if (a > 0 && r >= 255 - tolerance && g >= 255 - tolerance && b >= 255 - tolerance) {
        data[i] = targetR;
        data[i + 1] = targetG;
        data[i + 2] = targetB;
      }
    }
  
    ctx.putImageData(imageData, 0, 0);
}
  
class Renderer {
    static TEXT_SIZE = 30;
    static CELL_SIZE = 150;

    static DEFAULT_WIDTH  = 5;
    static DEFAULT_HEIGHT = 5;

    constructor(ctx, engine) {
        this.ctx = ctx;
        this.eng = engine;

        this.grid_width = Renderer.DEFAULT_WIDTH;
        this.grid_height = Renderer.DEFAULT_HEIGHT;

        this.setupOpponentVisuals("#888FFF");
        this.setupPlayerVisuals();
    }

    scaledToPixels(x, y, w, h) {
        const width = this.ctx.canvas.width;
        const height = this.ctx.canvas.height;

        return {
            "x": x*width,
            "y": y*height,
            "w": w*width,
            "h": h*height,
        }
    }

    pixelsToScaled(x, y) {
        const width = this.ctx.canvas.width;
        const height = this.ctx.canvas.height;

        return {
            "x": x / width,
            "y": y / height
        }
    }

    drawText(text, x, y, align="left") {
        const ctx = this.ctx;

        ctx.font = `${Renderer.TEXT_SIZE}px jersey20`;
        ctx.textAlign = align;
        ctx.textBaseline = "middle";
        let td = ctx.measureText(text);
        const text_pos = this.scaledToPixels(x, y, 0.1, 0.1);
        if(align == "center") {
            ctx.fillStyle = "black"
            ctx.fillRect(text_pos.x-(td.width/2), text_pos.y+(Renderer.TEXT_SIZE*0.3), td.width+10, Renderer.TEXT_SIZE+10)
        } else {
            ctx.fillStyle = "black"
            ctx.fillRect(text_pos.x, text_pos.y+(Renderer.TEXT_SIZE*0.3), td.width+10, Renderer.TEXT_SIZE+10)
        }
        
        ctx.fillStyle = "white";
        ctx.fillText(text, text_pos.x+7, text_pos.y+Renderer.TEXT_SIZE);
    }

    refreshAntialiasing(antialiasing) {
        const ctxs = [this.ctx];
        ctxs.forEach(ctx => {
            ctx.webkitImageSmoothingEnabled = antialiasing;
            ctx.mozImageSmoothingEnabled = antialiasing;
            ctx.imageSmoothingEnabled = antialiasing;
        })
    }

    render() {
        const ctx = this.ctx;

        const width = ctx.canvas.width;
        const height = ctx.canvas.height;
        ctx.clearRect(0, 0, width, height)

        const cell = Renderer.CELL_SIZE;

        const gridPixelWidth = this.grid_width * cell;
        const gridPixelHeight = this.grid_height * cell;

        const offsetX = (width - gridPixelWidth) / 2;
        const offsetY = (height - gridPixelHeight) / 2;

        for (let y = 0; y < this.grid_height; y++) {
            for (let x = 0; x < this.grid_width; x++) {
                const val = this.eng.grid.get(`${x},${y}`);
                if(!val) {
                    ctx.fillStyle = "rgba(255, 255, 255, 0.05)"
                    ctx.fillRect(offsetX + x * cell + 0.5, offsetY + y * cell + 0.5, cell, cell);
                } else {
                    ctx.fillStyle = "rgba(255, 0, 0, 0.2)"
                    ctx.fillRect(offsetX + x * cell + 0.5, offsetY + y * cell + 0.5, cell, cell);
                }
            }
        }

        ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
        ctx.lineWidth = 1;
        ctx.beginPath();

        for (let x = 0; x <= this.grid_width; x++) {
            const px = Math.round(offsetX + x * cell)+0.5;
            ctx.moveTo(px, offsetY);
            ctx.lineTo(px, offsetY + gridPixelHeight);
        }

        for (let y = 0; y <= this.grid_height; y++) {
            const py = Math.round(offsetY + y * cell)+0.5;
            ctx.moveTo(offsetX, py);
            ctx.lineTo(offsetX + gridPixelWidth, py);
        }

        ctx.stroke();

        if(((this.grid_width*cell) + 500) < width) {
            ctx.drawImage(this.avatar_canvas.canvas, 0+Math.cos(performance.now()*0.001)*15, 0+Math.sin(performance.now()*0.003)*25)
            ctx.drawImage(this.player_canvas.canvas, width-250+Math.sin((performance.now()-12900)*-0.002)*11, height-250+Math.cos((performance.now()-12900)*-0.0025)*29)
        } else {
            const diff = ((this.grid_width*cell) + 500) - width;
            if(diff > 250) return;
            const size = 250-(diff/2);

            ctx.drawImage(this.avatar_canvas.canvas, 0+Math.cos(performance.now()*0.001)*15, 0+Math.sin(performance.now()*0.003)*25, size, size);
            ctx.drawImage(this.player_canvas.canvas, width-(size)+Math.sin((performance.now()-12900)*-0.002)*11, height-(size)+Math.cos((performance.now()-12900)*-0.0025)*29, size, size);
        }
    }

    setupOpponentVisuals(color) {
        const a = this.eng.loader.getImage("avatar");
        const c = document.createElement("canvas");
        c.width = a.naturalWidth;
        c.height = a.naturalHeight;
        const cc = c.getContext("2d");
        cc.drawImage(a, 0, 0);
        this.avatar_canvas = cc;
        if(color == "#000000") return;
        imgWhiteToHex(this.avatar_canvas, 250, 250, color);
    }

    setupPlayerVisuals() {
        const a = this.eng.loader.getImage("avatar");
        const c = document.createElement("canvas");
        c.width = a.naturalWidth;
        c.height = a.naturalHeight;
        const cc = c.getContext("2d");
        cc.drawImage(a, 0, 0);
        this.player_canvas = cc;
        const user = JSON.parse(window.localStorage.getItem("user"));
        if(user.settings.color == "#000000") return;
        imgWhiteToHex(this.player_canvas, 250, 250, user.settings.color);
    }
}

export class EssotereEngine {
    constructor(ctx) {
        this.ctx = ctx;
        this.loader = new Loader();

        this._previousElapsed = null;

        this.grid = new Map();

        this.mousePressed = false;
        this.mousePos = vec.two(0, 0);

        this.abort_controller = new AbortController();
        this.keyboard = new Keyboard(this.abort_controller);
    }

    get(x, y) { return this.grid.get(`${x},${y}`) }
    set(x, y, value) { this.grid.set(`${x},${y}`, value) }

    eventInit() {
        const ac = this.abort_controller;

        window.addEventListener("resize", () => { this._resize() }, { signal: ac.signal });
    
        window.addEventListener("mousedown", e => {
            e.preventDefault();
            if (e.button == 0) {
                this.mousePressed = true;
                this.mousePos.xySetIp(e.clientX, e.clientY);

                this.onClick();
            }
        }, { signal: ac.signal });
    
        window.addEventListener("mouseup", e => {
            if (e.button == 0) this.mousePressed = false;
        }, { signal: ac.signal });
    
        window.addEventListener("mousemove", e => {
            this.mousePos.xySetIp(e.clientX, e.clientY);
        }, { signal: ac.signal });

        this.keyboard.listenForEvents(["KeyA"])
        this.keyboard.setFunctionOnKeyPress("KeyA", () => {
            console.log("son")
        })
    }
    async loadFont() {
        const jersey20 = new FontFace('Jersey20', `url("/res/Jersey20-Regular.ttf")`);
        try {
            const loadedFont = await jersey20.load();
            document.fonts.add(loadedFont);
            console.log('loaded jersey 20 into browser fonts');
        } catch (error) { console.error(`jersey 20 load failed: \n${error}`) }
    }
    async init(antialiasing) {
        this.antialiasing = antialiasing;
        await this.load();

        this.eventInit();
    
        window.requestAnimationFrame(this.tick.bind(this));
    }
    async load() {
        const l = this.loader;

        await l.loadImage("avatar", "../../res/mini/esotericbattler/test_avatar.png");

        this.renderer = new Renderer(this.ctx, this);
        this._resize();
    }

    exit() {}

    onClick() {
        const grid = this.mouseToWorld();

        console.log(grid.toString())

        if(grid.x <= this.renderer.grid_width && grid.x >= 0 && grid.y <= this.renderer.grid_height && grid.y >= 0) {
            this.set(grid.x, grid.y, 1)
        }
    }

    mouseToWorld() {
        const width = this.ctx.canvas.width;
        const height = this.ctx.canvas.height;
        const rect = this.ctx.canvas.getBoundingClientRect();

        const gridPixelWidth  = this.renderer.grid_width  * Renderer.CELL_SIZE;
        const gridPixelHeight = this.renderer.grid_height * Renderer.CELL_SIZE;

        const offsetX = (width - gridPixelWidth) / 2;
        const offsetY = (height - gridPixelHeight) / 2;
    
        const gx = Math.floor((this.mousePos.x - (rect.left+offsetX)) / (Renderer.CELL_SIZE));
        const gy = Math.floor((this.mousePos.y - (rect.top+offsetY))  / (Renderer.CELL_SIZE));

        return vec.two(gx, gy)
    }

    update(delta) {}

    tick(elapsed) {
        if(this.kill) return;
        if (this._previousElapsed === null) {
            this._previousElapsed = elapsed;
            this.renderer.render();
            window.requestAnimationFrame(this.tick.bind(this));
            return;
        }
    
        const delta = Math.min(
            (elapsed - this._previousElapsed) / 1000,
            0.12
        );
    
        this._previousElapsed = elapsed;
    
        this.update(delta);
    
        this.renderer.render();
        window.requestAnimationFrame(this.tick.bind(this));
    }

    _resize() {
        this.renderer.refreshAntialiasing(this.antialiasing)
        this.renderer.render();
    }
}

const c = document.getElementById("canvas");
c.width = window.innerWidth;
c.height = window.innerHeight;
const e = new EssotereEngine(c.getContext("2d"));