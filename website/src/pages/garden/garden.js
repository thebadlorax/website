/**
 * author thebadlorax
 * github: https://github.com/thebadlorax
 * copyright 2026
*/

// DICK (Dynamic Interactive ClicK-based) Engine

/* TODO:
 * compress settings portion of the save file
 * seed the color picker of each grid slot in the dirt simulation to keep it the same when you refresh
 * move sprite init out of setupSprites() / init() and into sceneData
 * maybe start splitting stuff into multiple files
 * make it so effects can wait until a promise is completed, so saves can have an actual loading screen instead of just swapping in view
 * 
 * link arcade save cycle w/ main save cycle / integrate saves
*/

/* IDEAS:
 * apply timezones (scaled down to relevant time)
 *  -> real life dome outside of the main dome, the garden there provides stat buffs, and that day night cycle is based on real life day night
 * prestige system (does nothing)
 * literal skill tree
 *  -> alternate: mind garden (seperate garden in your mind(?) that gives passives and actives)
 * add combat (old game's combat?)
 * story -> happens around you, randomly, through enviromental stuff (you have to look for it kinda)
 *  -> if it's actually random and not tied to certain actions how will it end?
 *  -> release in chapters?
 * puzzles -> promptobjects?
 * transmutations
*/

/* SPRITE RENDER LAYERS:
 * 0: behind everything but above garden bg
 * 1 -> 99: normal z layer behavior
 * 100: above hands and simulations but below promptobject
 * 101: above everything including promptobject
 * 102: above the black border
*/

import { 
    Loader, drawRotatedImage, getRandomFromList, easeOutBack, easeInBack, 
    gzipCompressString, gzipDecompressString, downloadBlob, pickFile, trackPromise,
    asyncIDBwaitForTransactionCompletion, gzipCompressUInt8, gzipDecompressUInt8,
    generateRandomString, shuffle
} from "../mini/mini-common.js";
import { Vector, Maths, Rect2D, PhysicsContext2D, PhysicsSquare2D, getSquareAsVertices, getRandomPointInRect } from "../mini/maths.js";
import { getApiLink, clamp, formatSeconds, formatNumber, checkIfDisabled } from "../common.js";
import { ArcadeEngine } from "./arcade/engine.js";
import { EssotereEngine } from "./essoterre/engine.js";

if(window.localStorage.getItem("user") == null) {
    alert("make an account");
    window.location.href = `${location.protocol}//${location.host}/?account`;
}

const disabledCheck = async () => { if(await checkIfDisabled("garden")) window.location.href = "/" }
await disabledCheck()

class Keyboard {
    _keys = {};
    _key_functions = {};
    constructor() {
        window.addEventListener('keydown', this._onKeyDown.bind(this));
        window.addEventListener('keyup', this._onKeyUp.bind(this));

        window.addEventListener("blur", () => {
            for (const key in this._keys) {
                this._keys[key] = false;
            }
        });

        document.addEventListener("visibilitychange", () => {
            if(document.hidden) {
                for (const key in this._keys) {
                    this._keys[key] = false;
                }
            }
        });

        this.waiting = false;
    };

    listenForEvents(keys) {
        keys.forEach(function (key) {
            this._keys[key] = false;
        }.bind(this));
    };

    setFunctionOnKeyPress(key, fn) {
        this._key_functions[key] = fn;
    }

    _onKeyDown(event) {
        var keyCode = event.code;
        if(keyCode in this._keys) {
            event.preventDefault();
            this._keys[keyCode] = true;
            if(this._key_functions[keyCode] != undefined) this._key_functions[keyCode]();
        }
    };

    _onKeyUp(event) {
        var keyCode = event.code;
        if(keyCode in this._keys) {
            event.preventDefault();
            this._keys[keyCode] = false;
        }

        if(keyCode === "MetaLeft" || keyCode === "MetaRight") {
            for (const key in this._keys) {
                if(key !== "MetaLeft" && key !== "MetaRight") {
                    this._keys[key] = false;
                }
            }
        }
    };

    isDown(keyCode) {
        if(!(keyCode in this._keys)) {
            throw new Error('Keycode ' + keyCode + ' is not being listened to');
        }
        return this._keys[keyCode];
    }

    waitForKeyPress() {
        const toggle = () => {
            this.waiting = false;
        }
        this.waiting = true;
        return new Promise(resolve => {
            function handler(event) {
                window.removeEventListener("keydown", handler);
                toggle();
                resolve(event);
            }
    
            window.addEventListener("keydown", handler);
        });
    }
}

class DataWriter {
    static EMPTY = () => { return new Uint8Array(new ArrayBuffer(0)); }
    
    static EMPTY_UINT4 = () =>  { return 0b0000 }
    static EMPTY_UINT8 = () =>  { return 0b00000000 }
    static EMPTY_UINT16 = () => { return 0b0000000000000000 }
    static EMPTY_UINT32 = () => { return 0b00000000000000000000000000000000 }
    
    data = [];

    writeUint8(value) { this.data.push(value & 0xFF) }
    writeUint16(value) {
        this.data.push(
            (value >>> 8) & 0xFF,
            value & 0xFF
        );
    }
    writeUint32(value) { this.data.push(
        (value >>> 24) & 0xFF,
        (value >>> 16) & 0xFF,
        (value >>> 8) & 0xFF,
        value & 0xFF
    ) }
    writeString(value, sixteenBit = false) {
        const bytes = new TextEncoder().encode(value);
        sixteenBit ? this.writeUint16(bytes.length) : this.writeUint32(bytes.length)
        for(const byte of bytes) this.data.push(byte);
    }

    toUint8Array() { return new Uint8Array(this.data) }
}
class DataReader {
    data;
    offset = 0;

    constructor(data) {
        this.data = data instanceof Uint8Array ? data : new Uint8Array(data);
    }

    readUint8() { return this.data[this.offset++]; }

    readUint16() {
        const value =
            (this.data[this.offset] << 8) |
            this.data[this.offset + 1];

        this.offset += 2;

        return value;
    }

    readUint32() {
        const value =
            (this.data[this.offset] << 24) |
            (this.data[this.offset + 1] << 16) |
            (this.data[this.offset + 2] << 8) |
            this.data[this.offset + 3];

        this.offset += 4;

        return value >>> 0;
    }

    readString(sixteenBit = false) {
        const length = sixteenBit
            ? this.readUint16()
            : this.readUint32();

        const bytes = this.data.slice(
            this.offset,
            this.offset + length
        );

        this.offset += length;

        return new TextDecoder().decode(bytes);
    }
}
class DirtSimulation {
    constructor(ctx) {
        this.ctx = ctx;
        this._previousElapsed = null;
    
        this.CELLSIZE = 10;
    
        this.bounds = { x: 0, y: 0, w: 0, h: 0 };
    
        this.gridWidth = 200;
        this.gridHeight = 200;
    
        this.resetArrays();

        this.image = this.ctx.createImageData(
            this.gridWidth * this.CELLSIZE,
            this.gridHeight * this.CELLSIZE
        );

        this.canPlace = false;
        this.typeToPlace = 0;

        this.typeColors = [
            [ // dirt
                [101, 67, 33],
                [121, 85, 48],
                [139, 99, 57],
                [158, 117, 72] 
            ],
            [ // sand
                [193, 177, 133],
                [210, 194, 157],
                [220, 203, 171],
                [222, 204, 183] 
            ],
        ]
    
        this.mousePressed = false;
        this.mousePos = [0, 0];
        this.flip = false;
    }

    resetArrays() {
        const size = this.gridWidth * this.gridHeight;
        this.grid = new Uint8Array(size);
        this.velocity = new Float32Array(size);
        this.progress = new Float32Array(size);
        this.colors = new Uint8Array(size);
        this.types = new Uint8Array(size);
        this.updated = new Uint8Array(size);
    }

    setBounds(bounds) { this.bounds = bounds }

    index(x, y) { return y * this.gridWidth + x }

    isInside(x, y) {
        const cx = this.gridWidth / 2;
        const radius = this.gridWidth / 2;
        const cy = 25;
    
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
    
        return dx * dx + dy * dy <= radius * radius;
    }

    get(x, y) {
        if (x < 0 || x >= this.gridWidth || y < 0 || y >= this.gridHeight) return 0;
        return this.grid[this.index(x, y)];
    }
    
    isSolid(x, y) {
        if (x < 0 || x >= this.gridWidth || y < 0 || y >= this.gridHeight) return true;
        if (!this.isInside(x, y)) return true;
        return this.grid[this.index(x, y)] === 1;
    }

    isInsideSimulation(gx, gy) {
        return !(gx < 0 || gx >= this.gridWidth || gy < 0 || gy >= this.gridHeight || !this.isInside(gx, gy));
    }

    set(x, y, value) {
        if (x < 0 || x >= this.gridWidth || y < 0 || y >= this.gridHeight) return;

        const i = this.index(x, y);
        this.grid[i] = value;
        if (value === 1) {
            const type = this.typeToPlace;
            this.types[i] = type;
            this.colors[i] = Math.floor(Math.random() * this.typeColors[type].length);
        } else { this.types[i] = 0; this.colors[i] = 0; }
    }

    moveCell(x1, y1, x2, y2) {
        const from = this.index(x1, y1);
        const to = this.index(x2, y2);
    
        this.grid[from] = 0;
        this.grid[to] = 1;
    
        this.types[to] = this.types[from];
        this.colors[to] = this.colors[from];
    
        this.velocity[to] = this.velocity[from];
        this.progress[to] = this.progress[from];
    
        this.types[from] = 0;
        this.colors[from] = 0;
        this.velocity[from] = 0;
        this.progress[from] = 0;
    }

    getRadiusData(gx, gy, radius) {
        const found_types = new Map();
        let total = 0;

        for(let y = 0; y < this.gridHeight; y++) {
            for(let x = 0; x < this.gridWidth; x++) {
                const dx = x + 0.5 - gx;
                const dy = y + 0.5 - gy;

                const inside = dx * dx + dy * dy <= radius * radius;
                if(!inside) continue;

                const i = this.index(x, y);
                const type = this.types[i];
                const exists = this.grid[i] !== 0;
                if(!exists) continue;
                total++;

                if(found_types.get(type) == null) found_types.set(type, 0);
                found_types.set(type, found_types.get(type)+1);
            }
        }

        const percentages = new Array();
        found_types.entries().map(e => e[1]).forEach(n => {
            percentages.push(n/total);
        })

        return {
            "type_count": found_types,
            "total": total,
            "percentages": percentages
        };
    }

    canSeeTheSky(gx, gy, tolerance, yoff, size) {
        let found = 0;
        for(let x = -size; x < size; x++) {
            for(let y = -size; y < size; y++) {
                const nx = gx + x;
                const ny = gy + y - yoff;

                const i = this.index(nx, ny);
                const exists = this.grid[i] !== 0;
                if(exists) found++;
            }
        }
        return found <= tolerance;
    }

    updateCell(x, y, delta) {
        const i = this.index(x, y);
    
        if (this.updated[i]) return;
        if (this.grid[i] !== 1) return;
    
        if (!this.isInside(x, y)) {
            this.set(x, y, 0);
            return;
        }
    
        this.updated[i] = 1;
    
        this.velocity[i] = clamp(this.velocity[i] + 50 * delta, 0, 10);
        this.progress[i] += this.velocity[i] * delta;
    
        let cellsToMove = Math.floor(this.progress[i]);
        if (cellsToMove > 8) cellsToMove = 8;
    
        let moved = 0;
    
        for (let d = 1; d <= cellsToMove; d++) {
            if (this.isSolid(x, y + d)) break;
            moved = d;
}
    
        if (moved > 0) { this.moveCell(x, y, x, y + moved); return; }
    
        const leftOpen = !this.isSolid(x - 1, y + 1);
        const rightOpen = !this.isSolid(x + 1, y + 1);
        const downOpen = !this.isSolid(x, y+1);
    
        if (leftOpen || rightOpen) {
            let dir; if (leftOpen && rightOpen) dir = Math.random() < 0.5 ? -1 : 1;
            else dir = leftOpen ? -1 : 1;
    
            this.moveCell(x, y, x + dir, y + 1);
            return;
        } else if(downOpen) {
            this.moveCell(x, y, x, y + 1);
            return;
        }
    
        this.velocity[i] = 0;
        this.progress[i] = 0;
    }

    update(delta) {
        this.updated.fill(0);
    
        if (this.mousePressed && this.canPlace) {
            const scaleX = this.gridWidth / this.bounds.w;
            const scaleY = this.gridHeight / this.bounds.h;
    
            const localMouseX = this.mousePos[0] - this.bounds.x;
            const localMouseY = this.mousePos[1] - this.bounds.y;
    
            const gx = Math.floor(localMouseX * scaleX);
            const gy = Math.floor(localMouseY * scaleY);
    
            for (let y = -4; y <= 4; y++) {
                for (let x = -4; x <= 4; x++) {
                    if (Math.random() > 0.8) this.set(gx + x, gy + y, 1);
                }
            }
        }
    
        for (let y = this.gridHeight - 1; y >= 0; y--) {
            const leftToRight = Math.random() < 0.5;
            const xStart = leftToRight ? 0 : this.gridWidth - 1;
            const xEnd = leftToRight ? this.gridWidth : -1;
            const xStep = leftToRight ? 1 : -1;
    
            for (let x = xStart; x !== xEnd; x += xStep) this.updateCell(x, y, delta);
        }
    }

    render() {
        const ctx = this.ctx;
        const image = this.image;
        const pixels = image.data;
    
        pixels.fill(0);
    
        const width = this.gridWidth * this.CELLSIZE;
    
        for (let y = 0; y < this.gridHeight; y++) {
            for (let x = 0; x < this.gridWidth; x++) {
                const i = this.index(x, y);
                if (this.grid[i] === 0) continue;
    
                const color = this.typeColors[this.types[i]][this.colors[i]];
    
                for (let py = 0; py < this.CELLSIZE; py++) {
                    for (let px = 0; px < this.CELLSIZE; px++) {
    
                        const pixelIndex = ((y * this.CELLSIZE + py) * width + (x * this.CELLSIZE + px)) * 4;
    
                        pixels[pixelIndex] = color[0];
                        pixels[pixelIndex + 1] = color[1];
                        pixels[pixelIndex + 2] = color[2];
                        pixels[pixelIndex + 3] = 255;
                    }
                }
            }
        }
    
        ctx.putImageData(image, 0, 0);
    }

    async serializeBinary() {
        const writer = new DataWriter();
        writer.writeUint8(this.gridWidth);
        writer.writeUint8(this.gridHeight);
        const size = this.gridWidth * this.gridHeight;
        let n = DataWriter.EMPTY_UINT8();
        for(let x = 0; x < size; x += 7) {
            for(let y = 0; y < 7 && x + y < size; y++) {
                n |= (this.grid[x + y] & 1) << y;
            }
        
            writer.writeUint8(n);
            n = DataWriter.EMPTY_UINT8();
        }

        for(let x = 0; x < size; x += 2) {
            const type1 = this.types[x] & 15;
            const type2 = (this.types[x + 1] ?? 0) & 15;
        
            writer.writeUint8(type1 | (type2 << 4));
        }

        const data = writer.toUint8Array();
        return await gzipCompressUInt8(data);
    }
    
    async deserializeBinary(rawData) {
        if(rawData == null) return
        const data = await gzipDecompressUInt8(rawData);
        const reader = new DataReader(data);
        const width = reader.readUint8();
        const height = reader.readUint8();

        const size = width * height;

        const grid = new Uint8Array(size);
        for(let x = 0; x < size; x += 7) {
            const n = reader.readUint8();
        
            for(let y = 0; y < 7 && x + y < size; y++) {
                grid[x + y] = (n >> y) & 1;
            }
        }

        const types = new Uint8Array(size);
        const colors = new Uint8Array(size);
        for(let x = 0; x < size; x += 2) {
            const n = reader.readUint8();
        
            const a = n & 15;
            types[x] = a;
            colors[x] = Math.floor(Math.random() * this.typeColors[a].length);
        
            if(x + 1 < size) {
                const b = (n >> 4) & 15
                types[x + 1] = b;
                colors[x + 1] = Math.floor(Math.random() * this.typeColors[b].length);
            }
        }

        this.grid.set(grid);
        this.types.set(types);

        this.colors.set(colors);
        this.velocity.fill(0);
        this.progress.fill(0);
        this.updated.fill(0);
    }
}

class Animation {
    constructor(frames, speed) {
        this.frames = frames;
        this.speed = speed;

        this.onComplete = null;
        this.hasCompleted = false;
        this.repeat = true;

        this.random = false;

        this.timer = 0;
        this.frame = 0;
    }

    setRepeatIp(flag) {
        this.repeat = flag;
        return this;
    }

    reset() {
        this.frame = 0;
        this.hasCompleted = false;
    }

    setFrame(frame) {
        this.timer = 0;
        this.frame = frame;
    }

    progress(delta, eng) {
        this.timer += delta;
        if(this.timer > this.speed) {
            this.timer = 0;
            if(this.frame+1 >= this.frames.length) {
                if(this.onComplete != null && !this.hasCompleted) {
                    this.onComplete(eng);
                    this.hasCompleted = true;
                }
                if(this.repeat) {
                    this.reset()
                }
                if(this.random) this.frames = shuffle(this.frames);
                return;
            }
            this.frame += 1;
        }
    }

    get() {
        return this.frames[this.frame];
    }

    repeats(flag) {
        this.repeat = flag;
        return this;
    }
}

class Animator {
    constructor() {
        this.animations = {};
        this.current = null;
        this.current_key = null;
    }
    addAnim(animation, key) {
        this.animations[key] = animation;
    }
    changeAnim(key) {
        this.current = this.animations[key];
        this.current_key = key;
    }
    resetAnim(...keys) {
        keys.forEach(key => this.animations[key].reset())
    }
    resetAndChangeAnim(key) {
        this.resetAnim(key, this.current_key); 
        this.changeAnim(key);
    }
    update(delta, eng) {
        if(this.current.speed == -1) return;
        this.current.progress(delta, eng);
    }
    get() {
        if(this.current == null) return;
        return this.current.get()
    }
}

class Sprite {
    constructor(rect, animator, scene) {
        this.rect = rect; this.anim = animator;
        this.scene = scene; this.layer = 1; this.hidden = false
        this.extraData = {
            "renderOffset": Vector.two(0, 0),
            "updateFn": (delta) => {},
            "renderFn": null
        }
    }

    getBounds(bounds) {
        return new Rect2D(
            Vector.two(
                bounds.x + bounds.w * this.rect.pos.x,
                bounds.y + bounds.h * this.rect.pos.y
            ),
            bounds.w * this.rect.w,
            bounds.h * this.rect.h
        )
    }

    update(delta) {
        this.anim.progress(delta);
    }

    render(ctx, bounds, eng) {
        if(this.hidden) return;
        const bb = this.getBounds(bounds);
        const off = this.extraData.renderOffset;
        if(this.extraData.renderFn != null) {
            this.extraData.renderFn(ctx, bounds, eng);
            return;
        }
        ctx.drawImage(this.anim.get(), bb.pos.x + off.x, bb.pos.y + off.y, bb.w, bb.h);
    }

    // builder functions
    isHidden(flag=true) {
        this.hidden = flag;
        return this;
    }
}

class Clickbox {
    constructor(rect, onclick) {
        this.rect = rect;
        this.onclick = onclick;
        this.active = true;
        this.cursor = "pointer";

        this.id = generateRandomString(5)

        this.extraData = {};
        this.useAbsoluteCoordinates = false;
        this.useAbsoluteScaling = false;
        this.important = false;

        this.movable = false;
        this.restricedAxies = {
            "positiveHorizontal": false,
            "negativeHorizontal": false,
            "positiveVertical": false,
            "negativeVertical": false
        }
    }

    getBounds(bounds) {
        return {
            x: this.useAbsoluteCoordinates ? this.rect.pos.x : bounds.x + bounds.w * this.rect.pos.x,
            y: this.useAbsoluteCoordinates ? this.rect.pos.y : bounds.y + bounds.h * this.rect.pos.y,
            w: this.useAbsoluteScaling ? this.rect.w : bounds.w * this.rect.w,
            h: this.useAbsoluteScaling ? this.rect.h : bounds.h * this.rect.h
        };
    }

    render(ctx, bounds) {
        let bb = this.getBounds(bounds);
        ctx.fillStyle = "rgba(255, 0, 0, 0.3)";
        ctx.fillRect(bb.x, bb.y, bb.w, bb.h);
    }

    // builder functions
    withCursorStyle(cursor) {
        this.cursor = cursor;
        return this;
    }
    usesAbsoluteCoordinates(flag=true) {
        this.useAbsoluteCoordinates = flag;
        return this;
    }
    usesAbsoluteScaling(flag=true) {
        this.useAbsoluteScaling = flag;
        return this;
    }
    isImportant(flag=true) {
        this.important = flag;
        return this;
    }
    isActive(flag=true) {
        this.active = flag;
        return this;
    }
    isMovable(flag=true) {
        this.movable = flag;
        this.cursor = "grab"; // use withCursorStyle() after isMovable() to use a different cursor type
        return this;
    }
    restrictAxiesOfMovement(...axies) {
        if(axies[0] != null) this.restricedAxies.positiveHorizontal = axies[0]
        if(axies[1] != null) this.restricedAxies.negativeHorizontal = axies[1]
        if(axies[2] != null) this.restricedAxies.positiveVertical = axies[2]
        if(axies[3] != null) this.restricedAxies.negativeVertical = axies[3]
        return this;
    }
    withHoverFn(fn) {
        this.extraData.hoverFn = fn;
        return this;
    }
    withExitFn(fn) {
        this.extraData.exitFn = fn;
        return this;
    }
    withReleaseFn(fn) {
        this.extraData.releaseFn = fn;
        return this;
    }
}

class Item {
    constructor(id, metadata={}) {
        this.id = id;
        this.metadata = metadata;
    }

    serialize() {
        return JSON.stringify({
            "id": this.id,
            "metadata": this.metadata
        })
    }
    static fromSerialized(data) {
        return new Item(data.id, data.metadata)
    }
}
class Save {
    static settings_index = {
        AUTOSAVE_INTERVAL: 0,
        DO_AUTOSAVES: 1,
        HIDE_NOTIFICATIONS: 2,
        TRANSPARENT_NOTIFICATIONS: 3,
        DO_CLOUDS: 4,
        SCENE_TRANSITION_SPEED: 5,
        DO_CURSOR_EFFECTS: 6,
        OPTIMIZE_DIRT: 7,
        PHYSICS_ITERATIONS: 8,
        GLOW_EFFECTS: 9,
        ANTIALIASING: 10,
        DO_CLOUD_SAVES: 11
    }
    static SETTINGS_DISPLAY_NAMES = [
        "autosave interval",
        "autosaving",
        "hide notifications",
        "transparent notifs",
        "clouds",
        "transition speed",
        "cursor effects",
        "dirt performance mode",
        "physics iterations",
        "glow effects",
        "antialiasing",
        "cloud saves"
    ]
    static PERFORMANCE_SETTINGS = {
        0: null,
        1: null,
        2: null,
        3: null,
        4: false,
        5: null,
        6: false,
        7: true,
        8: 1,
        9: false,
        10: null,
        11: null
    }
    static DEFAULT_SETTINGS = () => {return [
        60,
        true,
        false,
        false,
        true,
        400,
        true,
        false,
        10,
        true,
        false,
        Save.DOES_CLOUD_SAVES()
    ]}
    static DOES_CLOUD_SAVES = () => window.localStorage.getItem("garden_doLocalSaving") == null;
    constructor() {
        this.dirt = null;
        this.inventory = [];

        this.statistics = {
            playtime: 0,
            hands_opened: 0,
            clicks: 0,
            dialogues_opened: 0,
            days_passed: 0
        };

        this.arcade = null;

        this.time = Engine.STARTING_TIME;

        this.settings = Save.DEFAULT_SETTINGS();
    }

    optimizeSettingsForPerformance() { Object.values(Save.PERFORMANCE_SETTINGS).forEach((s, i) => { if(s != null) this.settings[i] = s })};

    addItemToInventory(item) { this.inventory.push(item) };
    removeItemFromInventory(item) { this.inventory.splice(this.inventory.indexOf(item)) };

    async serialize(eng) {
        await this.refreshValuesFromEngine(eng);
        return await gzipCompressString(JSON.stringify({
            "dirt": this.dirt.toBase64(),
            "settings": this.settings,
            "statistics": this.statistics,
            "time": this.time,
            "arcade": this.arcade
        }));
    }
    static async fromSerialized(data) {
        const json = JSON.parse(await gzipDecompressString(data));
        const save = new Save();
        if(json.dirt != null) save.dirt = Uint8Array.fromBase64(json.dirt);
        save.settings = json.settings;
        save.refreshLocalSaving();
        save.inventory.forEach(i => save.inventory.push(Item.fromSerialized(i)))
        save.statistics = json.statistics;
        save.time = json.time;
        save.arcade = json.arcade;
        return save;
    }

    refreshLocalSaving() { this.settings[11] = Save.DOES_CLOUD_SAVES() }

    async refreshValuesInEngine(eng) {
        if(this.dirt == null) eng.dirt.simulation.resetArrays();
        else await eng.dirt.simulation.deserializeBinary(this.dirt);
        eng.dirt.timeout_timer = 1;
        eng.data.time = this.time;
    }
    async refreshValuesFromEngine(eng) {
        this.dirt = await eng.dirt.simulation.serializeBinary();
        this.time = eng.data.time;
        if(eng.arcade_game) {
            const d = await eng.arcade_game.engine.save.serialize();
            this.arcade = d
        }
    }
}

// DATA
/* placeholders:
 * $$$[placeholder]$$$
 * name -> display name
*/
const ALL_DIALOGUE = {
    "shopkeep": {
        "idle": [
            {
                "lines": [
                    {
                        "text": "this job is soooo boring"
                    }
                ],
                "fns": { "onEnd": (eng) => { eng.spriteMap.shopkeep.anim.resetAndChangeAnim("idle") } }
            },
            {
                "lines": [
                    {
                        "text": "buy something or get out, punk"
                    }
                ],
                "fns": { "onEnd": (eng) => { eng.spriteMap.shopkeep.anim.resetAndChangeAnim("idle") } }
            },
            {
                "lines": [
                    {
                        "text": "y'know what would be good right now"
                    },
                    {
                        "text": "cottage cheese"
                    }
                ],
                "fns": { "onEnd": (eng) => { eng.spriteMap.shopkeep.anim.resetAndChangeAnim("idle") } }
            },
            {
                "lines": [
                    {
                        "text": "we're out of stock of a lot of things right now"
                    }
                ],
                "fns": { "onEnd": (eng) => { eng.spriteMap.shopkeep.anim.resetAndChangeAnim("idle") } }
            },
            {
                "lines": [
                    {
                        "text": "stop bothering me"
                    }
                ],
                "fns": { "onEnd": (eng) => { eng.spriteMap.shopkeep.anim.resetAndChangeAnim("idle") } }
            },
            {
                "lines": [
                    {
                        "text": "why are you talking to me, peasant?"
                    },
                    {
                        "text": "toil some more"
                    }
                ],
                "fns": { "onEnd": (eng) => { eng.spriteMap.shopkeep.anim.resetAndChangeAnim("idle") } }
            },
            {
                "lines": [
                    {
                        "text": "have you ever noticed we live under a dome"
                    }
                ],
                "fns": { "onEnd": (eng) => { eng.spriteMap.shopkeep.anim.resetAndChangeAnim("idle") } }
            }
        ]
    }, 
    "stopgo": {
        "idle": [
            {
                "lines": [
                    {
                        "text": "i am son of himself"
                    },
                    {
                        "text": "created by himself"
                    },
                    {
                        "text": "revere me"
                    }
                ],
                "fns": { "onEnd": (eng) => { eng.spriteMap.stopgo.anim.resetAndChangeAnim("idle") } }
            },
            {
                "lines": [
                    {
                        "text": "one does not mess around with cosmic forces like you do, at least without punishment"
                    },
                    {
                        "text": "your punishment will come"
                    }
                ],
                "fns": { "onEnd": (eng) => { eng.spriteMap.stopgo.anim.resetAndChangeAnim("idle") } }
            },
            {
                "lines": [
                    {
                        "text": "i will impart some humor upon you from my acquaintance in 263CE"
                    },
                    {
                        "text": 'Someone needled a jokester:'
                    },
                    {
                        "text": `"I had your wife, without paying a dime."`
                    },
                    {
                        "text": 'He replied:'
                    },
                    {
                        "text": `"It's my duty as a husband to couple with such a monstrosity.`
                    },
                    {
                        "text": `What made you do it?"`
                    },
                    {
                        "text": "he spoke of how it would be funny for eternity"
                    }
                ],
                "fns": { "onEnd": (eng) => { eng.spriteMap.stopgo.anim.resetAndChangeAnim("idle") } }
            },
            {
                "lines": [
                    {
                        "text": "your parents had to walk uphill both ways"
                    },
                    {
                        "text": "i watched her closely, i would know"
                    }
                ],
                "fns": { "onEnd": (eng) => { eng.spriteMap.stopgo.anim.resetAndChangeAnim("idle") } }
            },
            {
                "lines": [
                    {
                        "text": "divinity isn't all it's made to be, young lad"
                    },
                    {
                        "text": "i remember my own garden, growing between my hands as a young deity"
                    },
                    {
                        "text": "ohhh, my haands................ how i miss them."
                    },
                    {
                        "text": "now i must tend to time and space instead of my plants"
                    },
                    {
                        "text": "but i do not forget"
                    }
                    
                ],
                "fns": { "onEnd": (eng) => { eng.spriteMap.stopgo.anim.resetAndChangeAnim("idle") } }
            },
            {
                "lines": [
                    {
                        "text": "sometimes lads try to mess with spacetime, you know"
                    },
                    {
                        "text": "they don't know better, and they get smote"
                    },
                    {
                        "text": "nowadays we're not allowed to smite like that anymore, the olden days were better"
                    }
                ],
                "fns": { "onEnd": (eng) => { eng.spriteMap.stopgo.anim.resetAndChangeAnim("idle") } }
            },
            {
                "lines": [
                    {
                        "text": "that damn shop is always out of stock"
                    },
                    {
                        "text": "you still have to eat and drink as a deity"
                    }
                ],
                "fns": { "onEnd": (eng) => { eng.spriteMap.stopgo.anim.resetAndChangeAnim("idle") } }
            },
            {
                "lines": [
                    {
                        "text": "you know i'm still the same person in all of the timelines, right?"
                    },
                    {
                        "text": "don't think you can hide what you did that one time..."
                    }
                ],
                "fns": { "onEnd": (eng) => { eng.spriteMap.stopgo.anim.resetAndChangeAnim("idle") } }
            },
        ]
    } 
}
const plantData = {
    "grass": {
        "seeds": {
            "art": "garden-art-44"
        },
        "plant_requirments": {
            "type_percentages": [1], // only dirt
            "type_tolerance": 0.1,
            "exposed_to_sky": true,
            "total_needed": 60
        }
    }
}
const SAVE_CLICKBOX_ONCLICK = (eng, slot, lines) => {
    if(eng.data.save_information.selected_slot == slot) {
        eng.spriteMap.stopgo.anim.changeAnim("talk"); 
        eng.openDialogue({
            "lines": [
                {
                    "text": "hey you're already in that timeline"
                },
                {
                    "text": "don't mess with me"
                }
            ],
            "fns": {"onEnd": (eng) => { eng.spriteMap.stopgo.anim.resetAndChangeAnim("idle") }}
        });
        return;
    }
    eng.spriteMap.stopgo.anim.changeAnim("talk"); 
    if(!eng.data.save_information.saves[slot].exists) {
        lines.push({
            "text": "actually, do you know how hard it is to make a new timeline?"
        },
        {
            "text": "it's quite a lot of work. why should i, at your whim?"
        },
        {
            "text": "hmmm????"
        },
        {
            "text": "oh im just messing around here you go"
        })
    }
    eng.openDialogue({
        "lines": lines,
        "fns": { 
            "onEnd": async (eng) => { 
                const s = () => {
                    eng.data.blockClickboxes = true;
                    eng.swapScenes("garden", null, true, () => new Promise(async (resolve, reject) => {
                        await eng.swapSave(slot);  
                        await eng.refreshSave();
                        eng.spriteMap.stopgo.anim.resetAndChangeAnim("idle"); 
                        eng.data.blockClickboxes = false;
                        resolve();
                    }));
                }
                const local_data = await eng.getLocalSaveInformation();
                const cloud_data = await eng.getCloudSaveInformation();

                const conflicts = local_data.saves[slot].exists && cloud_data.saves[slot].exists;
                if(conflicts) {
                    const times = [local_data.saves[slot].time, cloud_data.saves[slot].time];
                    if(times[0] == times[1]) {
                        s(); return;
                    }
                    const local_is_newer = times[0] < times[1];

                    if(local_is_newer && window.localStorage.getItem("garden_doLocalSaving")) { 
                        s(); return; 
                    }
                    if(!local_is_newer && !window.localStorage.getItem("garden_doLocalSaving")) { 
                        s(); return; 
                    }

                    eng.data.overwrite_slot = slot;
                    eng.data.overwrite_text = `${local_is_newer ? `local` : `cloud`} save is newer`;
                    eng.swapScenes("overwrite");
                    return;
                }

                s()
            }
        }
    })
}
const sceneData = {
    "garden": {
        "renderFn": (eng, layer0Sprites) => {
            const ctx = eng.ctx;
            const bb = eng.getBoundingBox();
    
            const skyOffset = 155;
            const percent = (eng.data.time / eng.data.dayLength) * 100;
            const degrees = -(percent / 100) * 360 + skyOffset;
            const skyScale = 1.3;
    
            const skyW = bb.w * skyScale;
            const skyH = bb.h * skyScale;
    
            const skyX = bb.x + (bb.w - skyW) / 2;
            const skyY = bb.y + (bb.h - skyH) / 2;
    
            drawRotatedImage(
                ctx,
                eng.data.sky_img,
                skyX,
                skyY,
                skyW,
                skyH,
                degrees
            );

            layer0Sprites.forEach(s => s.render(ctx, bb));
    
            ctx.drawImage(eng.data.gardenbg, 0, 0, 512, 512, bb.x, bb.y, bb.w, bb.h);
        },
        "clickboxes": [
            new Clickbox(new Rect2D(Vector.two(0.33, 0.28), 0.1, 0.1), (eng) => { 
                eng.spriteMap.door.anim.changeAnim("open")
            }).withCursorStyle("alias")
        ],
        "sprites": [
            {
                "id": "door",
                "rect": new Rect2D(Vector.two(-0.125, -0.165), 1, 1),
                "animations": [
                    {
                        "key": "idle",
                        "images": ["garden-art-15"],
                        "speed": -1
                    },
                    {
                        "key": "open",
                        "onComplete": (eng) => {
                            eng.swapScenes("shop", () => { eng.spriteMap.door.anim.resetAnim("open"); eng.spriteMap.door.anim.changeAnim("idle") });
                        },
                        "images": ["garden-art-16", "garden-art-17", "garden-art-18"],
                        "speed": 0.1,
                        "repeat": false
                    }
                ]
            },
            {
                "id": "down_arrow",
                "rect": new Rect2D(Vector.two(0.17, 0.2), 0.8, 0.8),
                "animations": [
                    {
                        "key": "idle",
                        "images": ["garden-art-19", "garden-art-20", "garden-art-21", "garden-art-22", "garden-art-21", "garden-art-20", "garden-art-19"],
                        "speed": 0.13
                    }
                ],
                "hidden": true
            },
            {
                "id": "hands",
                "rect": new Rect2D(Vector.two(0, 1), 1, 1),
                "animations": [
                    {
                        "key": "idle",
                        "images": ["garden-art-26"],
                        "speed": -1
                    }
                ],
                "updateFn": (delta, eng) => {
                    const hands = eng.spriteMap.hands;
                    if(eng.data.hands.yVel != null) {
                        hands.rect.pos.y = clamp(hands.rect.pos.y + delta*eng.data.hands.yVel, eng.data.hands.clamp[0], eng.data.hands.clamp[1])
                    }
                },
                "renderFn": (ctx, bb, eng) => {
                    const hands = eng.spriteMap.hands;
                    const bounds = hands.getBounds(eng.getBoundingBox());
                    ctx.drawImage(hands.anim.get(), bounds.pos.x, bounds.pos.y, bounds.w, bounds.h);
                }
            }
        ]
    },
    "shop": {
        "renderFn": (eng) => {
            const ctx = eng.ctx;
            const bb = eng.getBoundingBox();
    
            ctx.drawImage(eng.loader.getImage("garden-art-07"), 0, 0, 512, 512, bb.x, bb.y, bb.w, bb.h);
        },
        "clickboxes": [
            new Clickbox(new Rect2D(Vector.two(0.5, 0.28), 0.1, 0.1), (eng) => { 
                eng.spriteMap.shopkeep.anim.changeAnim("talk"); 
                eng.openRandomDialogueFromList(ALL_DIALOGUE.shopkeep.idle);
            }),
            new Clickbox(new Rect2D(Vector.two(0.145, 0.275), 0.16, 0.12), (eng) => { console.log("a") }),
            new Clickbox(new Rect2D(Vector.two(0.19, 0.06), 0.12, 0.14), (eng) => { console.log("b") }),
            new Clickbox(new Rect2D(Vector.two(0.41, 0.14), 0.1, 0.1), (eng) => { console.log("c") }),
            new Clickbox(new Rect2D(Vector.two(0.66, 0.08), 0.1, 0.1), (eng) => { console.log("d") }),
            new Clickbox(new Rect2D(Vector.two(0.83, 0.02), 0.1, 0.125), (eng) => { console.log("e") }),
            new Clickbox(new Rect2D(Vector.two(0.79, 0.185), 0.2, 0.15), (eng) => { console.log("f") })
        ],
        "movement": {
            "down": (eng) => {
                eng.swapScenes("garden")
            }
        },
        "sprites": [
            {
                "id": "shopkeep",
                "rect": new Rect2D(Vector.two(0.05, -0.162), 1, 1),
                "animations": [
                    {
                        "key": "idle",
                        "images": ["garden-art-11", "garden-art-12", "garden-art-13", "garden-art-14"],
                        "speed": 12
                    },
                    {
                        "key": "talk",
                        "images": ["garden-art-08", "garden-art-09", "garden-art-10", "garden-art-09"],
                        "speed": 0.3
                    }
                ]
            }
        ]
    },
    "saves": {
        "renderFn": (eng) => {
            const ctx = eng.ctx;
            const bb = eng.getBoundingBox();
    
            ctx.drawImage(eng.loader.getImage("garden-art-33"), 0, 0, 512, 512, bb.x, bb.y, bb.w, bb.h);
        },
        "clickboxes": [
            new Clickbox(new Rect2D(Vector.two(0.45, 0.45), 0.1, 0.25), (eng) => { 
                eng.spriteMap.stopgo.anim.changeAnim("talk"); 
                eng.openRandomDialogueFromList(ALL_DIALOGUE.stopgo.idle)
            }),

            new Clickbox(new Rect2D(Vector.two(0.15, 0.1), 0.2, 0.28), (eng) => { 
                SAVE_CLICKBOX_ONCLICK(eng, 0, [
                    {
                        "text": "well now, that's certainly a choice"
                    },
                    {
                        "text": `slot 1, is it?`
                    },
                    {
                        "text": "well now, you know what they say about swapping timelines...."
                    }
                ]);
            }).withHoverFn((eng) => {
                eng.spriteMap.stopgo.anim.resetAndChangeAnim("red")
            }).withExitFn((eng) => { eng.spriteMap.stopgo.anim.resetAndChangeAnim("idle") }),
            new Clickbox(new Rect2D(Vector.two(0.4, 0.1), 0.2, 0.28), (eng) => { 
                SAVE_CLICKBOX_ONCLICK(eng, 1, [
                    {
                        "text": "good pick, lad"
                    },
                    {
                        "text": `slot 2 it is then?`
                    },
                    {
                        "text": "well, off we go!"
                    }
                ]);
            }).withHoverFn((eng) => {
                eng.spriteMap.stopgo.anim.resetAndChangeAnim("green")
            }).withExitFn((eng) => { eng.spriteMap.stopgo.anim.resetAndChangeAnim("idle") }),
            new Clickbox(new Rect2D(Vector.two(0.65, 0.1), 0.2, 0.28), (eng) => { 
                SAVE_CLICKBOX_ONCLICK(eng, 2, [
                    {
                        "text": "you actually chose slot 3?"
                    },
                    {
                        "text": `why would you need 3 slots?`
                    },
                    {
                        "text": "3's an unlucky number, you know..."
                    }
                ]);
            }).withHoverFn((eng) => {
                eng.spriteMap.stopgo.anim.resetAndChangeAnim("blue")
            }).withExitFn((eng) => { eng.spriteMap.stopgo.anim.resetAndChangeAnim("idle") }),
        ],
        "movement": {
            "down": (eng) => {
                eng.swapScenes("garden", () => {
                    eng.toggleHands();
                    eng.data.hands.yVel = -100;
                })
            }
        },
        "sprites": [
            {
                "id": "stopgo",
                "rect": new Rect2D(Vector.two(0, 0.07), 1, 1),
                "animations": [
                    {
                        "key": "idle",
                        "images": ["garden-art-34"],
                        "speed": -1
                    },
                    {
                        "key": "red",
                        "images": ["garden-art-35"],
                        "speed": -1
                    },
                    {
                        "key": "green",
                        "images": ["garden-art-37"],
                        "speed": -1
                    },
                    {
                        "key": "blue",
                        "images": ["garden-art-39"],
                        "speed": -1
                    },
                    {
                        "key": "talk",
                        "images": ["garden-art-36", "garden-art-38", "garden-art-40"],
                        "speed": 0.8
                    },
                ]
            },
        ]
    },
    "overwrite": {
        "renderFn": (eng) => {
            const ctx = eng.ctx;
            const bb = eng.getBoundingBox();
    
            ctx.drawImage(eng.loader.getImage("garden-art-45"), 0, 0, 512, 512, bb.x, bb.y, bb.w, bb.h);

            if(eng.data.overwrite_text != null) {
                ctx.fillStyle = `rgba(255, 255, 255, 1)`;
                ctx.font = `normal ${bb.w*Engine.DIALOGUE_FONT_SCALING}px Jersey20`;
                const pos = Vector.two(
                    bb.x+(bb.w*0.05), 
                    bb.y+(bb.h*0.3)
                );
                ctx.fillText(eng.data.overwrite_text, pos.x, pos.y)
            }
        },
        "clickboxes": [
            new Clickbox(new Rect2D(Vector.two(0.4, 0.22), 0.1, 0.4), async (eng) => { 
                // cloud
                const slot = eng.data.overwrite_slot;
                eng.swapScenes("garden", null, true, () => new Promise(async (resolve, reject) => {
                    eng.data.blockClickboxes = true;
                    await eng.swapSave(slot); 
                    eng.setLocalSavingVariables(false); // turn off cloud saving
                    await eng.refreshSave();
                    await eng.uploadSaveData();
                    eng.data.blockClickboxes = false;
                    resolve();
                }));
            }).withHoverFn((eng) => {
                eng.spriteMap.overwrite_door.anim.changeAnim("left"); 
            }).withExitFn((eng) => { eng.spriteMap.overwrite_door.anim.resetAndChangeAnim("idle") }),
            new Clickbox(new Rect2D(Vector.two(0.52, 0.22), 0.12, 0.4), (eng) => { 
                // local
                const slot = eng.data.overwrite_slot;
                eng.swapScenes("garden", null, true, () => new Promise(async (resolve, reject) => {
                    eng.data.blockClickboxes = true;
                    await eng.swapSave(slot); 
                    eng.setLocalSavingVariables(true); // turn off cloud saving
                    await eng.refreshSave();
                    await eng.uploadSaveData();
                    eng.data.blockClickboxes = false;
                    resolve();
                }));
            }).withHoverFn((eng) => {
                eng.spriteMap.overwrite_door.anim.changeAnim("right"); 
            }).withExitFn((eng) => { eng.spriteMap.overwrite_door.anim.resetAndChangeAnim("idle") })
        ]
    },
    "arcade": {
        "renderFn": (eng) => {
            const ctx = eng.ctx;
            const bb = eng.getBoundingBox();
    
            ctx.drawImage(eng.loader.getImage("garden-art-53"), 0, 0, 512, 512, bb.x, bb.y, bb.w, bb.h);
        },
        "clickboxes": [
            new Clickbox(new Rect2D(Vector.two(0.3, 0.35), 0.27, 0.38), async (eng) => { 
                eng.launchArcade();
            })
        ],
        "sprites": [
            {
                "id": "arcade-machine",
                "rect": new Rect2D(Vector.two(0, 0), 1, 1),
                "animations": [
                    {
                        "key": "idle",
                        "images": ["garden-art-55", "garden-art-56", "garden-art-57", "garden-art-58", "garden-art-59", "garden-art-60", "garden-art-61", "garden-art-62", "garden-art-63", "garden-art-64"],
                        "speed": 0.07,
                        "random": true,
                        "repeat": true
                    }
                ]
            },
        ],
        "movement": {
            "down": (eng) => {
                eng.swapScenes("garden")
            }
        },
    },
    "arcade-playing": {
        "renderFn": (eng) => { eng.ctx.drawImage(eng.arcade_game.canvas, 0, 0, window.innerWidth, window.innerHeight) },
        "clickboxes": [],
        "fullscreen": true
    },
    "essoterre": {
        "renderFn": (eng) => { eng.ctx.drawImage(eng.arcade_game.canvas, 0, 0, window.innerWidth, window.innerHeight) },
        "clickboxes": [],
        "fullscreen": true
    }
}

class Engine {
    static STARTING_TIME = 190*1000;

    static SAVE_COOLDOWN = 2000;
    static SAVE_EXTENSION = "wonderfulandbeautifulsaveextension";

    static VERSION_OVERLAY_SIZE = 0.0125;
    static VERSION_OVERLAY_OPACITY = 0.2;
    static VERSION = [0, 0, 1]; 
    static VERSION_TEXT = `v${Engine.VERSION[0]}.${Engine.VERSION[1]}.${Engine.VERSION[2]}`;

    static DIALOGUE_FONT_SCALING = 0.045;

    constructor(ctx) {
        this.ctx = ctx;
        this.loader = new Loader();
        this.keyboard = new Keyboard();

        const scan = document.createElement("canvas");
        const scanctx = scan.getContext("2d", {
            willReadFrequently: true
        });
        scanctx.webkitImageSmoothingEnabled = false;
        scanctx.mozImageSmoothingEnabled = false;
        scanctx.imageSmoothingEnabled = false;

        const pcan = document.createElement("canvas");
        const pcanctx = pcan.getContext("2d");
        pcan.width = window.innerWidth;
        pcan.height = window.innerHeight;
        pcanctx.webkitImageSmoothingEnabled = false;
        pcanctx.mozImageSmoothingEnabled = false;
        pcanctx.imageSmoothingEnabled = false;
        this.physics = {
            "canvas": pcan,
            "ctx": pcanctx,
            "simulation": new PhysicsContext2D(Vector.four(0, 0, 512, 512)),
            "size": 512
        }
        this.dirt = {
            "canvas": scan,
            "simulation": new DirtSimulation(scanctx),
            "timeout_timer": 5
        }

        this.mouse = new Rect2D(Vector.two(0, 0), 10, 10);
        
        this.fps_data = [];

        this.data = {
            "scenetime": 0,
            "scene": "garden",
            "gardenbg": null,
            "scale": 1.5,
            "dayLength": (1000*60)*10, // ms
            "time": Engine.STARTING_TIME,
            "showClickboxes": false,
            "tabOutTime": 0,
            "cloudTimer": Math.floor(Math.random()*10),
            "cursorOverride": null,
            "lastSave": new Date().toLocaleTimeString(),
            "lastSavePerf": performance.now(),
            "timeToNextAutosave": null,
            "wantsToWipe": false, 
            "blockClickboxes": false,
            "lastHandlerPressed": null,
            "haltAutosaves": false,
            "frame": 0,
            "importedLocalSave": false,
            "tempCursor": {
                "cursor": null,
                "time": null
            },
            "hands": {
                "yVel": null,
                "clamp": [null, null],
                "active": false
            },
            "overwrite_text": "nothing",
            "currentClickboxes": [],
            "localDB": null,
            "heldClickbox": null,
            "heldClickboxOffset": Vector.two(0, 0),
            "timePaused": false,
            "cursorPlant": {
                "active": false,
                "seedPackClickbox": null
            },
            "notifications": [],
            "dialogue": {
                "active": false,
                "line": 0,
                "data": null,
                "last_dialogue": null,
                "timer": 0,
                speed: 25 // ms
            },
            "promptObject": {
                "active": false,
                "art": null,
                "cutArt": null,

                "startTime": null,
                "pos": null,
                "startPos": null,
                "angle": null,
                "startAngle": null,
                "size": null,
                "startSize": null,
                "endSize": null,

                "mode": "ease",

                "gravity": Vector.two(0, 0),
                "velocity": Vector.two(0, 0),

                "showCutDiagram": false,
                "cutDiagramHueShift": 0,
                "cutDiagramHueShiftFlag": false,
                "cutDiagramProgress": 0,
                "cutDiagramDirty": true,
                "forceCutArt": false,
                "canExit": false
            }
        }

        this.spriteMap = {}
        this.allSprites = [];
        this.screenEffects = [];
        this.globalClickboxes = [];

        this.block_movement = false;
    }

    async run() {
        const loading_div = document.getElementById("loading");
        const loading_text = document.getElementById("loading-text")
        const loadStartTime = performance.now();
        let dots = 0;
        const dot_interval = setInterval(() => {
            if(dots === 21) return;
            else if(dots === 6) {
                const ele = document.createElement("p");
                ele.id = "filler-text"
                ele.textContent = "this is taking a while...";
                loading_div.appendChild(ele);
            }
            else if(dots === 12) document.getElementById("filler-text").textContent = "this is taking a REALLY LONG TIME!"
            else if(dots === 20) {
                loading_text.textContent = "(:-[)|￣|_";
                document.getElementById("filler-text").textContent = "something is probably wrong :(";
                dots += 1;
                return;
            }
            loading_text.textContent += ".";
            dots += 1;
        }, 500)
        await this.load();
        await this.init();
        const loadTime = performance.now() - loadStartTime;
        console.log(`finished loading in ${loadTime/1000}s!`);
        
        clearInterval(dot_interval);
        loading_div.remove();
        this.ctx.canvas.style.display = "block";

        window.requestAnimationFrame(this.tick.bind(this));
    }
    async load() {
        let r = await fetch(getApiLink("/garden/files"));
        r = await r.json();
        await Promise.all(r.map(url => this.loader.loadImage(url.split(".")[0], `../res/garden/${url}`)));

        console.log(`loaded all ${r.length} assets into memory`);

        // font
        const jersey20 = new FontFace('Jersey20', `url("/res/Jersey20-Regular.ttf")`);
        try {
            const loadedFont = await jersey20.load();
            document.fonts.add(loadedFont);
            console.log('loaded jersey 20 into browser fonts');
        } catch (error) { console.error(`jersey 20 load failed: \n${error}`) }
    }
    async init() {
        this.ctx.webkitImageSmoothingEnabled = false;
        this.ctx.mozImageSmoothingEnabled = false;
        this.ctx.imageSmoothingEnabled = false;
        this.refreshBounds();
        await this.initIndexedDB();
        this.keyboard.listenForEvents(["Space", "KeyS", "KeyC", "KeyD", "KeyU", "KeyP", "KeyA", "KeyE"]);
        this.keyboard.setFunctionOnKeyPress("Space", () => {
            if(this.data.scene != "garden") return;
            this.toggleHands();
        })

        this.keyboard.setFunctionOnKeyPress("KeyA", async () => {
            if(["arcade", "arcade-playing"].includes(this.data.scene)) return;
            this.swapScenes("arcade", () => {})
        });
        this.keyboard.setFunctionOnKeyPress("KeyE", async () => {
            await this.launchEssoterre();
        })
        this.keyboard.setFunctionOnKeyPress("KeyS", async () => {
            if(this.arcade_game.active) return;
            try {
                if(performance.now()-this.data.lastSavePerf < Engine.SAVE_COOLDOWN) {
                    this.spawnNotification("wait a little bit", `you're on cooldown pal`, 1*1000, { "color": "rgba(155, 40, 40, 1)"});
                    return;
                } else if(this.data.importedLocalSave) {
                    await this.downloadLocalSave();
                    this.spawnNotification("backing up your save", `you can't upload local saves :(`, 6*1000, { "color": "rgba(155, 40, 40, 1)"});
                    return;
                }
                this.data.lastSavePerf = performance.now()
                await this.uploadSaveData();
                this.spawnNotification("saved the game", `last saved: ${this.data.lastSave}`, 3*1000, { "color": "rgba(255, 255, 255, 1)"});
                this.data.lastSave = new Date().toLocaleTimeString();
                this.data.timeToNextAutosave = this.save.settings[Save.settings_index.AUTOSAVE_INTERVAL];
                this.data.lastSavePerf = performance.now()
            } catch {
                this.spawnNotification("couldn't upload save", "backing up your save!", 5*1000, { "color": "rgba(155, 40, 40, 1)", fontSizes: [0.08, 0.06] })
                await this.downloadLocalSave();
            }
        })
        this.keyboard.setFunctionOnKeyPress("KeyC", async () => {
            if(this.arcade_game.active) return;
            this.dirt.simulation.resetArrays();
            this.dirt.timeout_timer = 5;
        });
        this.keyboard.setFunctionOnKeyPress("KeyP", async () => {
            if(this.arcade_game.active) return;
            this.data.timePaused = !this.data.timePaused;
        })
        this.keyboard.setFunctionOnKeyPress("KeyD", async () => {
            if(this.arcade_game.active) return;
            this.data.showClickboxes = !this.data.showClickboxes;
        })

        this.keyboard.setFunctionOnKeyPress("KeyU", async () => {
            if(this.arcade_game.active) return;
            this.update(prompt("seconds"));
        });

        window.addEventListener("resize", () => this.resize())
        this.ctx.canvas.addEventListener("mousemove", e => {
            this.mouse.pos.xySetIp(e.clientX, e.clientY);
            this.dirt.simulation.mousePos = [e.clientX, e.clientY];
        });

        this.ctx.canvas.addEventListener("mousedown", async e => {
            if(e.button === 0) await this.onClick();

            if(!this.data.promptObject.active && this.data.heldClickbox == null) {
                if(e.button === 0) this.dirt.simulation.typeToPlace = 0
                else this.dirt.simulation.typeToPlace = 1;
                if(!this.data.cursorPlant.active) this.dirt.simulation.mousePressed = true;
            }
        });
        
        this.ctx.canvas.addEventListener("mouseup", () => {
            this.onRelease();

            if(this.data.promptObject.active) return;
            this.dirt.simulation.mousePressed = false;
            this.dirt.timeout_timer = 5;
        });

        document.addEventListener("visibilitychange", () => {
            if(document.visibilityState === "hidden") {
                this.tabOutTime = performance.now(); 
            } else if(document.visibilityState === "visible") {
                if(this.tabOutTime > 0) {
                    const durationMs = performance.now() - this.tabOutTime;
                    
                    this.offlineProgress(durationMs)
                    this.tabOutTime = 0; 
                }
            }
        });

        document.addEventListener("contextmenu", e => { e.preventDefault(); })
        this.data.sky_img = this.loader.getImage("garden-art-06");
        const startingScene = 2;
        this.setSceneTime(startingScene);
        this.data.time = this.data.dayLength * 0.35;

        await this.refreshSave(); // must be before setupSprites
        this.data.timeToNextAutosave = this.save.settings[Save.settings_index.AUTOSAVE_INTERVAL]; // must be after refreshSave
        this.setupSprites();
        this.down_clickbox = new Clickbox(new Rect2D(Vector.two(0.45, 0.75), 0.18, 0.18), (eng) => { sceneData[eng.data.scene].movement.down(eng) })
            .withCursorStyle("alias").isActive(false)
        const bb = this.getBoundingBox();
        this.globalClickboxes.push(this.down_clickbox);
        this.refreshMovementArrows();

        const bounds = this.getBoundingBox();
        
        let timeout;
        const callHandler = (fn) => {
            if(timeout == null) timeout = performance.now()-1000;
            if(timeout > performance.now()-500) return;
            fn();
            timeout = performance.now();
        }
        const settings_handler = () => {
            const w = 125;
            this.data.wantsToWipe = false;

            this.physics.simulation.physicsObjects.forEach(o => o.extraData.floorCollision = false);
            
            if(this.data.lastHandlerPressed == "settings") {
                this.data.lastHandlerPressed = null; return;
            }
            this.data.lastHandlerPressed = "settings"

            for(let a = 0; a < this.save.settings.length; a++) {
                const o = new PhysicsSquare2D(Vector.two(clamp(Math.floor(Math.random() * this.physics.size), w, this.physics.size - w/2), (3*-w) + Math.random()*(2*w)), w);
                o.draw = (ctx) => {
                    const invHalf = -o.size / 2;
                    const s = this.save.settings[a];

                    ctx.save();
                    ctx.translate(o.pos.x, o.pos.y);
                    ctx.rotate(o.angle);

                    if(Number.isInteger(s)) ctx.fillStyle = "blue"
                    else ctx.fillStyle = s ? "green" : "grey"
                    ctx.fillRect(invHalf, invHalf, o.size, o.size)

                    ctx.fillStyle = "black";
                    ctx.textAlign = "center";
                    ctx.textBaseline = "middle"
                    ctx.font = `${bb.w*0.016}px Jersey20`
                    ctx.rotate(-o.angle);
                    ctx.fillText(Save.SETTINGS_DISPLAY_NAMES[a], invHalf+(o.size/2), invHalf+(o.size/3))
                    ctx.font = `${bb.w*0.03}px Jersey20`;
                    ctx.fillText(this.save.settings[a], invHalf+(o.size/2), invHalf+(o.size/1.5))
                    ctx.restore();
                }
                switch(typeof this.save.settings[a]) {
                    case "boolean": {
                        o.onclick = async () => {
                            this.save.settings[a] = !this.save.settings[a];
                            switch(a) {
                                case 10: {
                                    this.refreshAntiAliasing();
                                    break;
                                }
                                case 11: {
                                    //await this.uploadSaveData();
                                    this.spawnNotification(`${this.save.settings[a] ? "disabling" : "enabling"} local saving`, "this applies to all saves", 6*1000, { "color": "rgba(255, 255, 255, 1)" })
                                    this.setLocalSavingVariables(!this.save.settings[a]);
                                    await this.uploadSaveData();
                                    break;
                                }
                            }
                        }; break
                    }
                    default: {
                        o.onclick = () => {
                            this.spawnNotification(`cant modify ${typeof this.save.settings[a]}`, Object.keys(Save.settings_index)[a], 1*1000, { "color": "rgba(155, 40, 40, 1)", fontSizes: [0.1, 0.06] })
                        }; break
                    }
                }
                
                this.physics.simulation.addObject(o)
            };

            const wipe_save = new PhysicsSquare2D(Vector.two(clamp(Math.floor(Math.random() * this.physics.size), w, this.physics.size - w/2), (3*-w) + Math.random()*(2*w)), w);
            wipe_save.draw = (ctx) => {
                const invHalf = -wipe_save.size / 2;

                ctx.save();
                ctx.translate(wipe_save.pos.x, wipe_save.pos.y);
                ctx.rotate(wipe_save.angle);

                ctx.fillStyle = "red";
                ctx.fillRect(invHalf, invHalf, wipe_save.size, wipe_save.size);

                ctx.fillStyle = "black";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.font = `${bb.w*0.03}px Jersey20`;
                ctx.rotate(-wipe_save.angle);
                ctx.fillText("wipe save", invHalf+(wipe_save.size/2), invHalf+(wipe_save.size/2));
                ctx.restore();
            }
            wipe_save.onclick = async () => {
                if(!this.data.wantsToWipe) {
                    this.spawnNotification("click again", "if you want to wipe :(", 1*1000, { "color": "rgba(155, 40, 40, 1)", fontSizes: [0.15, 0.06] })
                    this.data.wantsToWipe = true;
                    return;
                }
                this.data.wantsToWipe = false;
                this.spawnNotification("wiping save", "", 1*1000, { "color": "rgba(155, 40, 40, 1)", fontSizes: [0.15, 0.06] })

                const next_save = await this.wipeSave(this.data.save_information.selected_slot);
                const changed = next_save != this.data.save_information.selected_slot;
                let notif_text = [null, null];
                if(changed) {
                    notif_text[0] = "swapped saves";
                    notif_text[1] = `slot ${next_save+1} had data`
                } else {
                    notif_text[0] = "new save made";
                    notif_text[1] = `no other saves were found`
                }

                this.physics.simulation.physicsObjects.splice(this.physics.simulation.physicsObjects.indexOf(wipe_save), 1);

                await this.swapSave(next_save);
                this.swapScenes("garden", async () => {
                    await this.resetLocal();
                    await this.refreshSave();
                    await this.refreshSaveInformation();
                    this.spawnNotification(notif_text[0], notif_text[1], 3*1000, { "color": "rgba(255, 255, 255, 1)"})
                })
            }

            const optimize_for_performance = new PhysicsSquare2D(Vector.two(clamp(Math.floor(Math.random() * this.physics.size), w, this.physics.size - w/2), (3*-w) + Math.random()*(2*w)), w);
            optimize_for_performance.draw = (ctx) => {
                const invHalf = -optimize_for_performance.size / 2;

                ctx.save();
                ctx.translate(optimize_for_performance.pos.x, optimize_for_performance.pos.y);
                ctx.rotate(optimize_for_performance.angle);

                ctx.fillStyle = "pink";
                ctx.fillRect(invHalf, invHalf, optimize_for_performance.size, optimize_for_performance.size);

                ctx.fillStyle = "black";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.font = `${bb.w*0.02}px Jersey20`;
                ctx.rotate(-optimize_for_performance.angle);
                ctx.fillText("performance preset", invHalf+(optimize_for_performance.size/2), invHalf+(optimize_for_performance.size/2));
                ctx.restore();
            }
            optimize_for_performance.onclick = async () => {
                this.spawnNotification("optimizing settings", "", 1*1000, { "color": "rgba(155, 40, 40, 1)", fontSizes: [0.1, 0.06] })
                this.save.optimizeSettingsForPerformance();
            }

            const reset_to_default = new PhysicsSquare2D(Vector.two(clamp(Math.floor(Math.random() * this.physics.size), w, this.physics.size - w/2), (3*-w) + Math.random()*(2*w)), w);
            reset_to_default.draw = (ctx) => {
                const invHalf = -reset_to_default.size / 2;

                ctx.save();
                ctx.translate(reset_to_default.pos.x, reset_to_default.pos.y);
                ctx.rotate(reset_to_default.angle);

                ctx.fillStyle = "purple";
                ctx.fillRect(invHalf, invHalf, reset_to_default.size, reset_to_default.size);

                ctx.fillStyle = "black";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.font = `${bb.w*0.02}px Jersey20`;
                ctx.rotate(-reset_to_default.angle);
                ctx.fillText("reset settings", invHalf+(reset_to_default.size/2), invHalf+(reset_to_default.size/2));
                ctx.restore();
            }
            reset_to_default.onclick = async () => {
                this.spawnNotification("resetting settings", "", 1*1000, { "color": "rgba(155, 40, 40, 1)", fontSizes: [0.1, 0.06] })
                this.save.settings = Save.DEFAULT_SETTINGS();
            }

            const download_local_save = new PhysicsSquare2D(Vector.two(clamp(Math.floor(Math.random() * this.physics.size), w, this.physics.size - w/2), (3*-w) + Math.random()*(2*w)), w);
            download_local_save.draw = (ctx) => {
                const invHalf = -download_local_save.size / 2;

                ctx.save();
                ctx.translate(download_local_save.pos.x, download_local_save.pos.y);
                ctx.rotate(download_local_save.angle);

                ctx.fillStyle = "orchid";
                ctx.fillRect(invHalf, invHalf, download_local_save.size, download_local_save.size);

                ctx.fillStyle = "black";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.font = `${bb.w*0.022}px Jersey20`;
                ctx.rotate(-download_local_save.angle);
                ctx.fillText("download save", invHalf+(download_local_save.size/2), invHalf+(download_local_save.size/2));
                ctx.restore();
            }
            download_local_save.onclick = async () => {
                await this.downloadLocalSave()
            }

            const import_local_save = new PhysicsSquare2D(Vector.two(clamp(Math.floor(Math.random() * this.physics.size), w, this.physics.size - w/2), (3*-w) + Math.random()*(2*w)), w);
            import_local_save.draw = (ctx) => {
                const invHalf = -import_local_save.size / 2;

                ctx.save();
                ctx.translate(import_local_save.pos.x, import_local_save.pos.y);
                ctx.rotate(import_local_save.angle);

                ctx.fillStyle = "orchid";
                ctx.fillRect(invHalf, invHalf, import_local_save.size, import_local_save.size);

                ctx.fillStyle = "black";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.font = `${bb.w*0.022}px Jersey20`;
                ctx.rotate(-import_local_save.angle);
                ctx.fillText("import save", invHalf+(import_local_save.size/2), invHalf+(import_local_save.size/2));
                ctx.restore();
            }
            import_local_save.onclick = async () => {
                await this.importLocalSave();
            }

            this.physics.simulation.addObjects(wipe_save, optimize_for_performance, reset_to_default, download_local_save, import_local_save)
        };
        this.data.promptObject.cutDiagram = [this.loader.getImage("garden-art-41"), this.loader.getImage("garden-art-42")]
        const seeds_handler = () => {
            const w = 0.2*bounds.w;

            this.physics.simulation.physicsObjects.forEach(o => o.extraData.floorCollision = false);

            if(this.data.lastHandlerPressed == "seeds") {
                this.data.lastHandlerPressed = null;
                return;
            }
            this.data.lastHandlerPressed = "seeds"
            
            const onSeedClick = (object) => {
                this.data.promptObject.active = true;
                this.data.promptObject.art = object.art;
                this.data.promptObject.cutArt = this.loader.getImage("garden-art-43");
                this.data.promptObject.startTime = performance.now();

                this.data.promptObject.pos = object.pos.copy();
                this.data.promptObject.startPos = object.pos.copy();

                this.data.promptObject.angle = object.angle;
                this.data.promptObject.startAngle = object.angle;

                this.data.promptObject.size = object.size;
                this.data.promptObject.startSize = object.size;
                this.data.promptObject.endSize = object.size*4;

                this.data.promptObject.showCutDiagram = true;
                this.data.promptObject.cutDiagramClickbox.active = true;

                this.data.promptObject.canExit = true;

                this.data.promptObject.onExit = () => {
                    object.hidden = false;
                    this.data.promptObject.cutDiagramClickbox.active = false;
                }

                this.data.promptObject.onCut = () => {
                    this.physics.simulation.physicsObjects.splice(this.physics.simulation.physicsObjects.indexOf(object), 1);
                }

                object.hidden = true;
            }
            for(let a = 0; a < 10; a++) {
                const a = Math.random() > 0.5 ? this.loader.getImage("garden-art-29") : this.loader.getImage("garden-art-28");
                const o = new PhysicsSquare2D(Vector.two(clamp(Math.floor(Math.random() * this.physics.size), w, this.physics.size - w/2), (3*-w) + Math.random()*(2*w)), w);
                o.art = a
                o.draw = (ctx) => {
                    if(o.hidden) return;
                    ctx.save();
                    ctx.translate(o.pos.x, o.pos.y);
                    ctx.rotate(o.angle);
                    const invHalf = -o.size / 2;
                    ctx.drawImage(o.art, invHalf, invHalf, o.size, o.size)
                    ctx.restore();
                }
                o.onclick = () => {
                    onSeedClick(o);
                }
                this.physics.simulation.addObject(o)
            };
        }
        const exit_handler = () => {
            window.location.href = "/"
        }
        const saves_handler = () => {
            this.swapScenes("saves");
            //this.toggleHands();
        }
        const unlocks_handler = () => {
            const w = 100;

            this.physics.simulation.physicsObjects.forEach(o => o.extraData.floorCollision = false);

            if(this.data.lastHandlerPressed == "unlocks") {
                this.data.lastHandlerPressed = null;
                return;
            }
            this.data.lastHandlerPressed = "unlocks"

            const constructStatisticObject = (label, stat, sizes) => {
                const o = new PhysicsSquare2D(Vector.two(clamp(Math.floor(Math.random() * this.physics.size), w, this.physics.size - w/2), (3*-w) + Math.random()*(2*w)), w);
                o.draw = (ctx) => {
                    const invHalf = -o.size / 2;
    
                    ctx.save();
                    ctx.translate(o.pos.x, o.pos.y);
                    ctx.rotate(o.angle);
    
                    ctx.fillStyle = "grey";
                    ctx.fillRect(invHalf, invHalf, o.size, o.size);
    
                    ctx.fillStyle = "black";
                    ctx.textAlign = "center";
                    ctx.font = `${bb.w*sizes[0]}px Jersey20`
                    ctx.rotate(-o.angle);
                    ctx.fillText(label, invHalf+(o.size/2), invHalf+(o.size/3))
                    ctx.font = `${bb.w*sizes[1]}px Jersey20`
                    ctx.fillText(stat(), invHalf+(o.size/2), invHalf+(o.size*0.9))
                    ctx.restore();
                }
                o.onclick = async () => {
                    console.log("yo")
                }

                return o;
            }

            this.physics.simulation.addObjects(
                constructStatisticObject("playtime", () => { return formatSeconds(this.save.statistics.playtime*1000) }, [0.03, 0.02]),
                constructStatisticObject("hands raised", () => { return formatNumber(this.save.statistics.hands_opened) }, [0.02, 0.03]),
                constructStatisticObject("clicks", () => { return formatNumber(this.save.statistics.clicks) }, [0.03, 0.02]),
                constructStatisticObject("days passed", () => { return formatNumber(this.save.statistics.days_passed) }, [0.02, 0.03]),
            )
        }

        this.hand_clickboxes = [
            // seeds bracelet
            new Clickbox(new Rect2D(Vector.two(0.05, 0.75), 0.25, 0.1),    () => { callHandler(seeds_handler, "seeds") }).withCursorStyle("pointer"),

            // settings bracelet
            new Clickbox(new Rect2D(Vector.two(0.71, 0.77), 0.045, 0.09),  () => { callHandler(settings_handler, "settings") }).withCursorStyle("pointer"),
            new Clickbox(new Rect2D(Vector.two(0.76, 0.75), 0.055, 0.06),  () => { callHandler(settings_handler, "settings") }).withCursorStyle("pointer"),
            new Clickbox(new Rect2D(Vector.two(0.825, 0.75), 0.04, 0.035), () => { callHandler(settings_handler, "settings") }).withCursorStyle("pointer"),
            new Clickbox(new Rect2D(Vector.two(0.87, 0.725), 0.06, 0.04),  () => { callHandler(settings_handler, "settings") }).withCursorStyle("pointer"),

            // exit bracelet
            new Clickbox(new Rect2D(Vector.two(0.73, 0.88), 0.04, 0.03),   () => { callHandler(exit_handler, "exit") }).withCursorStyle("alias"),
            new Clickbox(new Rect2D(Vector.two(0.76, 0.875), 0.05, 0.025), () => { callHandler(exit_handler, "exit") }).withCursorStyle("alias"),
            new Clickbox(new Rect2D(Vector.two(0.78, 0.84), 0.05, 0.03),   () => { callHandler(exit_handler, "exit") }).withCursorStyle("alias"),
            new Clickbox(new Rect2D(Vector.two(0.82, 0.82), 0.05, 0.03),   () => { callHandler(exit_handler, "exit") }).withCursorStyle("alias"),
            new Clickbox(new Rect2D(Vector.two(0.86, 0.8), 0.05, 0.03),    () => { callHandler(exit_handler, "exit") }).withCursorStyle("alias"),
            new Clickbox(new Rect2D(Vector.two(0.9, 0.78), 0.05, 0.03),    () => { callHandler(exit_handler, "exit") }).withCursorStyle("alias"),
            
            // saves bracelet
            new Clickbox(new Rect2D(Vector.two(0.75, 0.93), 0.04, 0.03),   () => { callHandler(saves_handler, "saves") }).withCursorStyle("pointer"),
            new Clickbox(new Rect2D(Vector.two(0.78, 0.925), 0.05, 0.025), () => { callHandler(saves_handler, "saves") }).withCursorStyle("pointer"),
            new Clickbox(new Rect2D(Vector.two(0.8, 0.89), 0.05, 0.03),    () => { callHandler(saves_handler, "saves") }).withCursorStyle("pointer"),
            new Clickbox(new Rect2D(Vector.two(0.84, 0.87), 0.05, 0.03),   () => { callHandler(saves_handler, "saves") }).withCursorStyle("pointer"),
            new Clickbox(new Rect2D(Vector.two(0.88, 0.85), 0.05, 0.03),   () => { callHandler(saves_handler, "saves") }).withCursorStyle("pointer"),
            new Clickbox(new Rect2D(Vector.two(0.92, 0.83), 0.05, 0.03),   () => { callHandler(saves_handler, "saves") }).withCursorStyle("pointer"),

            // unlocks bracelet
            new Clickbox(new Rect2D(Vector.two(0.75, 0.98), 0.04, 0.03),   () => { callHandler(unlocks_handler, "unlocks") }).withCursorStyle("pointer"),
            new Clickbox(new Rect2D(Vector.two(0.78, 0.975), 0.05, 0.025), () => { callHandler(unlocks_handler, "unlocks") }).withCursorStyle("pointer"),
            new Clickbox(new Rect2D(Vector.two(0.8, 0.94), 0.05, 0.03),    () => { callHandler(unlocks_handler, "unlocks") }).withCursorStyle("pointer"),
            new Clickbox(new Rect2D(Vector.two(0.84, 0.92), 0.05, 0.03),   () => { callHandler(unlocks_handler, "unlocks") }).withCursorStyle("pointer"),
            new Clickbox(new Rect2D(Vector.two(0.88, 0.9), 0.05, 0.03),    () => { callHandler(unlocks_handler, "unlocks") }).withCursorStyle("pointer"),
            new Clickbox(new Rect2D(Vector.two(0.92, 0.88), 0.05, 0.03),   () => { callHandler(unlocks_handler, "unlocks") }).withCursorStyle("pointer"),
        ]
        this.hand_clickboxes.forEach(c => c.active = false)
        this.globalClickboxes = this.globalClickboxes.concat(this.hand_clickboxes).reverse();

        const seed_pack_seed_clickbox = new Clickbox(new Rect2D(Vector.two(0.5, 0.5), 0.1, 0.1), () => {})
            .isImportant().isActive(false).isMovable().restrictAxiesOfMovement(true, true, true, true)
            .withReleaseFn(() => {
                const e = this.dirt.simulation;
                
                const scaleX = e.gridWidth / e.bounds.w;
                const scaleY = e.gridHeight / e.bounds.h;

                const b = seed_pack_seed_clickbox.getBounds(bounds);
        
                const lx = (b.x + (b.w/2)) - e.bounds.x;
                const ly = (b.y + (b.h/2)) - e.bounds.y;
        
                const gx = Math.floor(lx * scaleX);
                const gy = Math.floor(ly * scaleY);

                const sky = e.canSeeTheSky(gx, gy, 20, 10, 3);
                const r = e.getRadiusData(gx, gy, 5);

                const reqs = plantData.grass.plant_requirments;

                let err = false
                const error = () => {
                    err = true;

                    if(e.isInsideSimulation(gx, gy)) {
                        this.data.tempCursor.cursor = "not-allowed";
                        this.data.tempCursor.time = 0.5;
                    }
                }

                if(reqs.exposed_to_sky != sky) error();
                if(r.total < reqs.total_needed) error();
                let types_ok = true;
                reqs.type_percentages.forEach((n, i) => {
                    const found = r.percentages[i];
                    if(!found) types_ok = false;
                    if(Math.abs(n-found) > reqs.type_tolerance) types_ok = false;
                })
                if(!types_ok) error();
                if(err) return;

                console.log("yay")
        });
        seed_pack_seed_clickbox.extraData.moveFn = () => {
            const seed = this.spriteMap.seed;
            if(seed.extraData.glowStrength > 0) seed.extraData.glowStrength -= 0.07;
            this.data.tempCursor.cursor = null;
            seed.rect.pos.xySetIp(seed_pack_seed_clickbox.rect.pos.x-.2, seed_pack_seed_clickbox.rect.pos.y-.2);
        }
        this.globalClickboxes.push(seed_pack_seed_clickbox);
        this.data.cursorPlant.seedPackClickbox = seed_pack_seed_clickbox;

        const cut_diagram_clickbox = new Clickbox(new Rect2D(Vector.two(0, 0), 0.12, 0.1), () => {})
            .isImportant().isActive(false).isMovable().restrictAxiesOfMovement(true, false, false, false);
        cut_diagram_clickbox.extraData.moveFn = () => {
            const bb = this.getBoundingBox();
            const curX = cut_diagram_clickbox.rect.pos.x * bb.w

            const endPos = this.data.promptObject.pos.x + this.data.promptObject.size / 2;
            const startX = (-(this.data.promptObject.size*0.95) / 2) + this.data.promptObject.pos.x;
            const progress = (curX - startX) / (endPos - startX);

            this.data.promptObject.cutDiagramProgress = clamp(progress, 0, 1);
            if(progress > .9 && this.data.promptObject.showCutDiagram) {
                this.data.promptObject.showCutDiagram = false;
                this.data.promptObject.forceCutArt = true;
                cut_diagram_clickbox.active = false;

                seed_pack_seed_clickbox.active = true;
                seed_pack_seed_clickbox.rect.pos.xySetIp(0.45, 0.45);
                this.spriteMap.seed.hidden = false;
                this.spriteMap.seed.anim.changeAnim("grass");
                this.spriteMap.seed.rect.pos.xySetIp(0.25, 0.25);
                this.spriteMap.seed.extraData.glowStrength = 1;

                this.data.promptObject.mode = "gravity";
                this.data.promptObject.gravity.xySetIp(/*(Math.floor(Math.random()*7)-3)*1000*/0, 5*1000)
                this.data.promptObject.canExit = false;

                if(this.data.promptObject.onCut != null) this.data.promptObject.onCut();
            }
        }
        this.globalClickboxes.push(cut_diagram_clickbox);
        this.data.promptObject.cutDiagramClickbox = cut_diagram_clickbox;

        document.title = "the garden"
        console.log("finished initializing")
    }
    tick(elapsed) {
        if(this._previousElapsed === null) {
            this._previousElapsed = elapsed;
            window.requestAnimationFrame(this.tick.bind(this));
            return;
        }

        this.frame = this.frame == 0 ? 1 : 0;
    
        const delta = Math.min(
            (elapsed - this._previousElapsed) / 1000,
            0.12
        );
    
        this._previousElapsed = elapsed;

        if(this.fps_data.length == 5) this.fps_data.pop();
        this.fps_data.push(delta || 0);

        if(!Number.isFinite(delta)) {
            window.requestAnimationFrame(this.tick.bind(this));
            return;
        };

        if(this.dirt.timeout_timer > 0 || this.dirt.simulation.mousePressed) {
            this.dirt.timeout_timer -= delta;
            if(this.save.settings[Save.settings_index.OPTIMIZE_DIRT]) {
                if(this.frame == 0) this.dirt.simulation.update(delta*2);
            } else this.dirt.simulation.update(delta);
            this.dirt.simulation.render()
        };

        this.physics.simulation.iterations = this.save.settings[Save.settings_index.PHYSICS_ITERATIONS];
        this.physics.simulation.step(delta);
        this.physics.simulation.draw(this.physics.ctx);

        this.update(delta);
        this.render();

        window.requestAnimationFrame(this.tick.bind(this));
    }

    launchArcade() {
        if(this.arcade_game.active) return;
        if(!this.arcade_game.ran) {
            this.arcade_game.engine.setKeybinds();
            this.arcade_game.engine.resetControls();
            this.arcade_game.engine.beginUpdating();
        }
        this.arcade_game.active = true;
        this.arcade_game.engine._resize();
        this.swapScenes("arcade-playing", () => { document.title = ArcadeEngine.NAME })
    }
    async arcadeInit() {
        const cache_gamedata = async () => {
            const user = JSON.parse(window.localStorage.getItem("user"));
            let d = await fetch(getApiLink("/garden/arcade/data/fetch"), { method: "POST", body: JSON.stringify({"name": user.account.name, "pass": user.account.pass})})
            d = await d.json();
            this.data.arcade_game_data = d;
        }
        const arcade_canvas = document.createElement("canvas");
        arcade_canvas.width = window.innerWidth;
        arcade_canvas.height = window.innerHeight;
        const arcade_ctx = arcade_canvas.getContext("2d");
        arcade_ctx.webkitImageSmoothingEnabled = false;
        arcade_ctx.mozImageSmoothingEnabled = false;
        arcade_ctx.imageSmoothingEnabled = false;
        if(this.data.arcade_game_data == null) await cache_gamedata();
        this.arcade_game = {
            "engine": new ArcadeEngine({...this.data.arcade_game_data, "save": this.save.arcade}),
            "ran": false,
            "canvas": arcade_canvas,
            "ctx": arcade_ctx,
            "active": false,
        }
        this.arcade_game.engine.run(arcade_ctx);
        const e = (silence=false, save=true) => {
            return new Promise(async (resolve, reject) => {
                const eng = this.arcade_game.engine;

                const has_progress = await this.arcade_game.engine.save.serialize() != this.save.arcade;
                if(save) await this.save.refreshValuesFromEngine(this);
                eng.abort_controller.abort()
                eng.kill = true;
    
                this.swapScenes("arcade", async () => {
                    if(has_progress) {
                        await this.uploadSaveData();
                        if(!silence) this.spawnNotification("arcade progress saved", `don't worry!`, 3*1000, { "color": "rgba(255, 255, 255, 1)"});
                    }
                    this.arcadeInit();
                    resolve();
                })
            })
        }
        this.arcade_game.engine.exit = e
        this.arcade_game.engine.reload = e
        this.arcade_game.engine.garden = {
            "save": async () => {
                if((performance.now() - this.arcade_game.last_save ?? performance.now()) < Engine.SAVE_COOLDOWN) {
                    this.spawnNotification("slow your roll pal", `you're on cooldown`, 1*1000, { "color": "rgba(155, 40, 40, 1)"});
                    return;
                }
                this.arcade_game.last_save = performance.now();
                await this.uploadSaveData();
                this.spawnNotification("arcade progress saved", `beep boop`, 3*1000, { "color": "rgba(255, 255, 255, 1)"});
                //console.log(this.save.arcade)
            },
            "wipeData": async () => {
                await e(true, false);
                this.save.arcade = null;
                this.spawnNotification("arcade progress wiped", `:(`, 3*1000, { "color": "rgba(255, 255, 255, 1)"});
            },
            "spawnNotification": this.spawnNotification,
            "active": () => { return this.arcade_game.active }
        }
        this.refreshTitle(this.data.scene);
    }

    async launchEssoterre() {
        if(this.essoterre != null) return;
        const essoterre_canvas = document.createElement("canvas");
        essoterre_canvas.width = window.innerWidth;
        essoterre_canvas.height = window.innerHeight;
        const essoterre_ctx = essoterre_canvas.getContext("2d");
        essoterre_ctx.webkitImageSmoothingEnabled = false;
        essoterre_ctx.mozImageSmoothingEnabled = false;
        essoterre_ctx.imageSmoothingEnabled = false;
        this.essoterre = {
            "canvas": essoterre_canvas,
            "ctx": essoterre_ctx,
            "engine": new EssotereEngine(essoterre_ctx)
        };
        this.essoterre.exit = () => {
            return new Promise(async (resolve, reject) => {
                const eng = this.essoterre.engine;

                eng.abort_controller.abort()
                eng.kill = true;
    
                this.swapScenes("arcade", async () => {
                    this.essoterre = null;
                    resolve();
                })
            })
        }
        await this.essoterre.engine.init();

        this.essoterre.engine._resize();
        this.swapScenes("essoterre", () => {  })
    }

    toggleHands() {
        if(this.data.promptObject.active) {
            if(!this.data.promptObject.canExit) return;
            
            this.data.promptObject.active = false;
            if(this.data.promptObject.onExit != null) this.data.promptObject.onExit();
        }
        const hand_amp = 3;

        this.data.lastHandlerPressed = null;

        this.data.hands = {
            "yVel": !this.data.hands.active ? hand_amp*-1 : hand_amp,
            "clamp": !this.data.hands.active ? [0, 1] : [-1, 1],
            "active": !this.data.hands.active
        };

        this.dirt.simulation.canPlace = this.data.hands.active;
        this.hand_clickboxes.forEach(c => c.active = this.data.hands.active)
        if(!this.data.hands.active) {
            this.physics.simulation.simulationVariables.GRAVITY = PhysicsContext2D.DEFAULT_SIM_VARIABLES().GRAVITY*4;
            this.physics.simulation.physicsObjects.forEach(o => o.extraData.floorCollision = false);
        } else {
            this.physics.simulation.simulationVariables.GRAVITY = PhysicsContext2D.DEFAULT_SIM_VARIABLES().GRAVITY;
            this.save.statistics.hands_opened += 1;
        }
    }

    openDialogue(data) {
        this.data.dialogue.data = data;
        this.reformatDialogue();
        this.data.dialogue.line = 0;
        this.data.dialogue.active = true;
        this.data.dialogue.timer = 0;
        this.setMovementBlocking(true);
    }

    openRandomDialogueFromList(l) {
        let nlist = l.filter(l1 => l1 != this.data.dialogue.last_dialogue);
        if(nlist.length == 0) nlist = l;
        const d = getRandomFromList(nlist);
        this.data.dialogue.last_dialogue = d;
        this.openDialogue(d);
    }
    async progressDialogue() {
        if((this.data.dialogue.timer*1000) < this.data.dialogue.data.lines[this.data.dialogue.line].text.length * this.data.dialogue.speed) {
            this.data.dialogue.timer = 100;
            return;
        }
        this.data.dialogue.line += 1;
        this.data.dialogue.timer = 0;
        if(this.data.dialogue.line >= this.data.dialogue.data.lines.length) await this.closeDialogue();
    }
    async closeDialogue() {
        const fn = this.data.dialogue.data.fns.onEnd;
        this.data.dialogue.data = null;
        this.data.dialogue.line = 0;
        this.data.dialogue.active = false;
        this.setMovementBlocking(false);
        if(fn != null) await fn(this);
    }
    reformatDialogue() {
        const user = JSON.parse(window.localStorage.getItem("user"));
        const lines = this.data.dialogue.data.lines;
        lines.forEach(l => {
            console.log(l)
            l.text = l.text.replaceAll("$$$name$$$", user.settings.display_name);
        })
        this.data.dialogue.data.lines = lines;
    }

    spawnNotification(title, subtitle, lifetime, opts = {
        color: "rgba(255, 255, 255, 1)",
        fontSizes: [0.1, 0.08]
    }) {
        const now = performance.now();
    
        const n = {
            creationTime: now,
            endTime: now + lifetime,
    
            enterDuration: 400,
            exitDuration: 300,
    
            title,
            subtitle,
            color: opts.color,
            fontSizes: opts.fontSizes,
            lifetime
        };
    
        this.data.notifications.push(n);
        return n;
    }

    offlineProgress(ms) {
        const sec = ms/1000;
        this.update(sec);
        if(sec > 3600) { // 1h
            this.spawnNotification("offline progress", `gone for ${formatSeconds(ms)}`, 4*1000, { "color": "rgba(255, 255, 255, 1)"});
        }
    }

    setupSprites() {
        Object.entries(sceneData).forEach(e => {
            const scene = e[0];
            const data = e[1];

            if(data.sprites == null) return;

            data.sprites.forEach(s => {
                const animator = new Animator();
                s.animations.forEach(a => {
                    const anim = new Animation(this.loader.fromList(a.images), a.speed).repeats(a.repeat ?? true);
                    if(a.onComplete != null) anim.onComplete = a.onComplete;
                    if(a.random) anim.random = true;
                    animator.addAnim(anim, a.key);
                })
                const sprite = this.createSprite(s.rect, animator, scene).isHidden(s.hidden ?? false);

                if(s.updateFn != null) sprite.extraData.updateFn = s.updateFn;
                if(s.renderFn != null) sprite.extraData.renderFn = s.renderFn;

                this.spriteMap[s.id] = sprite;
                sprite.anim.changeAnim(s.startAnim ?? "idle")
            })
        })

        let seed_animator = new Animator();
        Object.values(plantData).forEach((p, i) => seed_animator.addAnim(new Animation(this.loader.imageSet(p.seeds.art), -1), Object.keys(plantData)[i]));
        const seed = this.createSprite(new Rect2D(Vector.two(0, 0), 0.5, 0.5), seed_animator, "garden").isHidden();
        seed_animator.changeAnim(Object.keys(seed_animator.animations)[0])
        seed.layer = 100;
        seed.extraData.applyGlow = true;
        seed.extraData.renderFn = (ctx, bounds) => {
            const bb = seed.getBounds(bounds);

            if(this.save.settings[9] && seed.extraData.glowStrength > 0) {
                ctx.save()
                ctx.shadowColor = `rgba(${seed.extraData.glowColor ?? "255, 255, 255"}, ${seed.extraData.glowStrength})`;
                ctx.shadowBlur = 20;
                ctx.shadowOffsetX = 0;
                ctx.shadowOffsetY = 0;

                ctx.drawImage(seed.anim.get(), bb.pos.x, bb.pos.y, bb.w, bb.h);
                ctx.restore();
            } else {
                ctx.drawImage(seed.anim.get(), bb.pos.x, bb.pos.y, bb.w, bb.h);
            }
        }
        this.spriteMap.seed = seed;

        const colors = ["#b26161", "#569353", "#748ebc"];
        const setupSave = (art, pos, amp, speed, slot) => {
            let anim = new Animator();
            anim.addAnim(new Animation(this.loader.imageSet(`garden-art-${art}`), -1), "idle");
            const save = this.createSprite(new Rect2D(pos, 0.5, 0.5), anim, "saves");
            this.spriteMap[`saveSlot${slot}`] = save; // if i don't keep it in memory somewhere it likes to disappear sometimes
            anim.changeAnim("idle");

            save.extraData.time = 0;
            save.extraData.updateFn = (delta) => {
                save.extraData.time += delta * 0.1;
                save.rect.pos.y = Math.sin(save.extraData.time * speed) * amp;
            };
            save.extraData.renderFn = (ctx, bounds) => {
                const bb = save.getBounds(bounds);

                if(this.save.settings[9]) {
                    const selected = this.data.save_information.selected_slot == slot;
                    const exists = this.data.save_information.saves[slot].exists || selected;
    
                    ctx.save()
                    ctx.globalAlpha = exists ? 1 : 0.5
                    ctx.shadowColor = colors[slot];
                    ctx.shadowBlur = selected ? 40 : 0;
                    ctx.shadowOffsetX = 0;
                    ctx.shadowOffsetY = 0;
    
                    ctx.drawImage(save.anim.get(), bb.pos.x, bb.pos.y, bb.w, bb.h);
                    ctx.restore();
                } else {
                    ctx.drawImage(save.anim.get(), bb.pos.x, bb.pos.y, bb.w, bb.h);
                }
            }
        }

        setupSave(30, Vector.two(0, 0),    0.02,  30, 0);
        setupSave(31, Vector.two(0.25, 0), 0.013, 40, 1);
        setupSave(32, Vector.two(0.5, 0),  0.017, 25, 2);

        let overwrite_door_anim = new Animator();
        overwrite_door_anim.addAnim(new Animation(this.loader.imageSet("garden-art-46"), -1), "idle")
        overwrite_door_anim.addAnim(new Animation(this.loader.imageSet("garden-art-47"), -1), "left")
        overwrite_door_anim.addAnim(new Animation(this.loader.imageSet("garden-art-48"), -1), "right")
        const overwrite_door = this.createSprite(new Rect2D(Vector.two(0, 0), 1, 1), overwrite_door_anim, "overwrite");
        this.spriteMap.overwrite_door = overwrite_door;
        overwrite_door_anim.changeAnim("idle")
        
        const ee_create = (rect) => {
            const p = getRandomPointInRect(rect);
            let anim = new Animator();
            anim.addAnim(new Animation(this.loader.imageSet("garden-art-49"), -1), "idle")
            anim.addAnim(new Animation(this.loader.imageSet("garden-art-52", "garden-art-51", "garden-art-50", "garden-art-49"), 0.2).repeats(false), "open")
            anim.addAnim(new Animation(this.loader.imageSet("garden-art-49", "garden-art-50", "garden-art-51", "garden-art-52"), 0.1).repeats(false), "close")
            const e = this.createSprite(new Rect2D(Vector.two(p.x, p.y), 1, 1), anim, "overwrite");

            e.extraData.opacity = (0.1+Math.random()*0.2);
            e.extraData.time = 0;
            e.extraData.next = Math.floor(Math.random()*5);
            e.extraData.renderFn = (ctx) => {
                const bb = e.getBounds(this.getBoundingBox());

                ctx.save()
                ctx.globalAlpha = e.extraData.opacity;
                ctx.drawImage(anim.get(), bb.pos.x,  bb.pos.y,  bb.w,  bb.h);
                ctx.restore();
            }
            e.extraData.updateFn = (delta) => {
                e.extraData.time += delta;
    
                if(e.extraData.time > e.extraData.next) {
                    if(anim.current_key == "open") anim.resetAndChangeAnim("close")
                    else anim.resetAndChangeAnim("open")
    
                    e.extraData.time = 0;
                    e.extraData.next = Math.floor(Math.random()*5);
                }
            }
            anim.changeAnim("close")

            return e;
        }

        const top_rect =    new Rect2D(Vector.two(-0.4, -0.45), 0.8, 0.15);
        const bottom_rect = new Rect2D(Vector.two(-0.4, 0.28), 0.8, 0.12);

        const ee_group_create = (rect, count) => { let e = new Array(); for(let x = 0; x < count; x++) e.push(ee_create(rect)); return e; }
        const evil_eyes = [...ee_group_create(bottom_rect, 1+Math.floor(Math.random()*2)), ...ee_group_create(top_rect, 2+Math.floor(Math.random()*2))]
        this.spriteMap.evil_eyes = evil_eyes;
    }

    createSprite(rect, animator, scene) {
        let s = new Sprite(rect, animator, scene)
        this.allSprites.push(s)
        return s;
    }
    spawnCloud() {
        const anim = new Animator();
        anim.addAnim(new Animation(this.loader.imageSet(getRandomFromList(["garden-art-23", "garden-art-24", "garden-art-25"])), -1), "idle");
        const size = clamp(Math.random()*2, 0.45, 0.55)
        const cloud = this.createSprite(new Rect2D(Vector.two(0.8 + (Math.random() * 0.2), -Math.random()*0.2), size, size), anim, "garden");
        cloud.layer = 0;
        cloud.extraData.cloudSpeed = clamp(Math.random(), 0.1, 0.3) * 0.2;
        cloud.extraData.updateFn = (delta) => {
            cloud.rect.pos.x -= delta * cloud.extraData.cloudSpeed;
        
            if (cloud.rect.pos.x < -1) {
                const index = this.allSprites.indexOf(cloud);
                if (index !== -1) this.allSprites.splice(index, 1);
            }
        };
        cloud.extraData.renderFn = (ctx) => {
            if(this.data.scenetime == 6) ctx.filter = "brightness(50%)";
            const bb = cloud.getBounds(this.getBoundingBox());
            ctx.drawImage(cloud.anim.get(), bb.pos.x, bb.pos.y, bb.w, bb.h);
            ctx.filter = "none";
        }
        cloud.extraData.cloud = true;
        cloud.anim.changeAnim("idle");
    }

    setSceneTime(time) {
        this.data.scenetime = time;
        if(time == 1) this.save.statistics.days_passed += 1;
        this.changeGardenBg(`garden-art-0${this.data.scenetime-1}`)
    }

    refreshAntiAliasing() { this.setAntialiasing(this.save.settings[10]) }
    setAntialiasing(flag=true) {
        const ctxs = [this.ctx, this.dirt.simulation.ctx, this.physics.ctx, this.arcade_game.ctx]
        ctxs.forEach(ctx => {
            ctx.webkitImageSmoothingEnabled = flag;
            ctx.mozImageSmoothingEnabled = flag;
            ctx.imageSmoothingEnabled = flag;
        })
    }

    resize() {
        const canvas = this.ctx.canvas;
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;

        this.arcade_game.canvas.width = canvas.width;
        this.arcade_game.canvas.height = canvas.height;

        if(this.essoterre != null) {
            this.essoterre.canvas.width = canvas.width;
            this.essoterre.canvas.height = canvas.height;
        }

        this.refreshBounds();

        this.refreshAntiAliasing();
    }

    setMovementBlocking(flag) {
        this.block_movement = flag;
        this.refreshMovementArrows();
    }

    refreshMovementArrows() {
        let mvment = sceneData[this.data.scene].movement || {};
        if(this.block_movement) mvment = {};
        if(mvment.down != null) {
            this.down_clickbox.active = true;
            this.spriteMap.down_arrow.scene = this.data.scene;
            this.spriteMap.down_arrow.hidden = false;
        } else {
            this.down_clickbox.active = false;
            this.spriteMap.down_arrow.hidden = true;
        }
    }

    refreshTitle(newScene) { document.title = `the garden${newScene != "garden" ? ` - ${newScene}` : ""}` }
    swapScenes(newScene, onSwap=null, releaseHands=true, promise=null) {
        let e = this.applyScreenEffect("fadeOutIn", {"ms": this.save.settings[Save.settings_index.SCENE_TRANSITION_SPEED], "blackTime": 100, "promise": promise});
        this.data.blockClickboxes = true;
        e.onBlack = () => {
            this.data.scene = newScene;
            this.refreshTitle(newScene);
            this.refreshMovementArrows();

            if(this.data.hands.active && releaseHands) {
                this.toggleHands()
                this.data.hands.yVel = 100;
            }

            this.physics.simulation.physicsObjects = new Array();
            if(onSwap != null) onSwap();

            this.data.blockClickboxes = false;
        }
    }

    changeGardenBg(key) {
        this.data.gardenbg = this.loader.getImage(key);
    }

    refreshBounds() {
        const canvas_bounds = { "width": this.ctx.canvas.width, "height": this.ctx.canvas.height }
        const bg_size = 512;
        const scale = Math.min(
            canvas_bounds.width  / bg_size,
            canvas_bounds.height / bg_size
        );
        const total_xpadding = canvas_bounds.width-(bg_size*scale)
        const total_ypadding = canvas_bounds.height-(bg_size*scale)
        this.data.bb = {
            "x": Math.floor(total_xpadding/2),
            "y": Math.floor(total_ypadding/2),
            "w": Math.floor(bg_size*scale),
            "h": Math.floor(bg_size*scale)
        };

        this.dirt.simulation.setBounds(this.data.bb);
        this.dirt.canvas.width = this.dirt.simulation.gridWidth * this.dirt.simulation.CELLSIZE;
        this.dirt.canvas.height = this.dirt.simulation.gridHeight * this.dirt.simulation.CELLSIZE;
        this.dirt.timeout_timer = 5;

        this.physics.canvas.width = this.data.bb.w;
        this.physics.canvas.height = this.data.bb.h;

        const oldW = this.physics.simulation.bounds.z;
        const oldH = this.physics.simulation.bounds.w;

        const scaleX = this.data.bb.w / oldW;
        const scaleY = this.data.bb.h / oldH;

        for (const obj of this.physics.simulation.physicsObjects) {
            obj.pos.xyMulIp(scaleX, scaleY);
            obj.size *= (scaleX + scaleY)/2;
        }

        if (this.data.promptObject.active) {
            const p = this.data.promptObject;
            p.pos.xyMulIp(scaleX, scaleY);
            p.startPos.xyMulIp(scaleX, scaleY);
        
            const scale = (scaleX + scaleY) / 2;
        
            p.size *= scale;
            p.startSize *= scale;
            p.endSize *= scale;
        }

        this.physics.simulation.bounds = Vector.four(
            0,
            0,
            this.data.bb.w,
            this.data.bb.h
        );
    }

    getBoundingBox() {
        return this.data.bb;
    }

    applyScreenEffect(type, data) {
        switch(type) {
            case "fadeOutIn": {
                const ms = data.ms;
                const fadeInTime = Math.floor(ms/2);
                const fadeOutTime = Math.floor(ms/2);

                const e = {
                    "type": type,
                    "startTime": Date.now(),
                    "ms": data.ms,
                    "updateTime": Date.now(),
                    "blackTime": data.blackTime,
                    "fadeInTime": fadeInTime,
                    "fadeOutTime": fadeOutTime,
                    "onFinish": () => {},
                    "onBlack": () => {},
                    "promise": null,
                    "promiseStarted": false,
                    "onBlackCompleted": false
                }
                if(data.promise != null) e.promise = data.promise;

                this.screenEffects.push(e);

                return e;
            }
        }
    }
    updateEffects(delta) {
        this.screenEffects.forEach((e, index) => {
            switch(e.type) {
                case "fadeOutIn": {
                    const elapsed = e.updateTime - e.startTime;
                    if(!e.onBlackCompleted && elapsed >= (e.ms+e.blackTime)/2) {
                        if(e.promise != null) { 
                            if(!e.promiseStarted) {
                                e.promise = trackPromise(e.promise());
                                e.promiseStarted = true;
                            }
                            if(!e.promise.isResolved()) return 
                        }
                        e.onBlackCompleted = true;
                        e.onBlack();
                    }
                    e.updateTime += delta*1000;

                    if(elapsed >= e.ms+200) {
                        this.screenEffects.splice(index, 1);
                        return; 
                    }
                    break;
                }
            }
        });
    }

    drawTextWrap(text, x, y, maxWidth, lineHeight) {
        const ctx = this.ctx;
        const words = text.split(' ');
        let line = '';
        
        for (let n = 0; n < words.length; n++) {
          const testLine = line + words[n] + ' ';
          const metrics = ctx.measureText(testLine);
          const testWidth = metrics.width;
          
          if(testWidth > maxWidth && n > 0) {
            ctx.fillText(line, x, y);
            line = words[n] + ' ';
            y += lineHeight;
          } else line = testLine;
          
        }
        ctx.fillText(line, x, y);
    }

    async autosave() {
        if(this.data.importedLocalSave) return;
        if(this.arcade_game.active) {
            if(this.arcade_game.engine.combat.in_combat) return;
        }
        try {
            await this.uploadSaveData();
            this.spawnNotification("autosave", `last saved: ${this.data.lastSave}`, 3*1000, { "color": "rgba(255, 255, 255, 1)"});
            this.data.lastSave = new Date().toLocaleTimeString();
        } catch {
            this.spawnNotification("couldn't save properly", "backing up your save", 1*1000, { "color": "rgba(155, 40, 40, 1)", fontSizes: [0.08, 0.06] })
            await this.downloadLocalSave(true);
            this.data.haltAutosaves = true;
        }
    }

    render() {
        const ctx = this.ctx;
        const bb = this.getBoundingBox();
        ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);

        sceneData[this.data.scene].renderFn(this, this.allSprites.filter(s => s.scene == this.data.scene && s.layer == 0));
        if(this.data.scenetime == 6 && this.data.scene == "garden") ctx.filter = "brightness(50%)"
        this.allSprites.filter(s => s.scene == this.data.scene && s.layer > 0 && s.layer != 100).sort((a, b) => a.layer - b.layer).forEach(s => s.render(ctx, bb, this));
        if(this.data.dialogue.active) {
            const dialogue_rect = new Rect2D(
                Vector.two(
                    bb.x+(bb.w*0.05), 
                    bb.y+(bb.h*0.7)
                ), 
                bb.w-(bb.w*0.1), 
                (bb.w*0.25)
            )
            ctx.fillStyle = `rgba(255, 255, 255, 1)`;
            ctx.fillRect(dialogue_rect.pos.x, dialogue_rect.pos.y, dialogue_rect.w, dialogue_rect.h);
            ctx.strokeStyle = `rgba(0, 0, 0, 1)`;
            ctx.strokeRect(dialogue_rect.pos.x, dialogue_rect.pos.y, dialogue_rect.w, dialogue_rect.h);

            const dialogue_font_size = bb.w*Engine.DIALOGUE_FONT_SCALING;
            ctx.fillStyle = `rgba(0, 0, 0, 1)`;
            ctx.font = `normal ${dialogue_font_size}px Jersey20`;
            const line = this.data.dialogue.data.lines[this.data.dialogue.line].text;
            const characters = line.slice(0, this.data.dialogue.timer / this.data.dialogue.speed * 1000)
            this.drawTextWrap(characters, dialogue_rect.pos.x+(dialogue_font_size/2), dialogue_rect.pos.y+dialogue_font_size, dialogue_rect.w-bb.w*0.05, dialogue_font_size);
        }

        if(this.data.scenetime == 6) ctx.filter = `brightness(50%)`
        ctx.drawImage(this.dirt.canvas, bb.x, bb.y + (this.spriteMap.hands.rect.pos.y*bb.h), bb.w, bb.h);
        ctx.drawImage(this.physics.canvas, bb.x, bb.y);

        this.allSprites.filter(s => s.scene == this.data.scene && s.layer == 100).forEach(s => s.render(ctx, bb, this));

        if(this.data.promptObject.active) {
            ctx.save();
            ctx.translate(bb.x + this.data.promptObject.pos.x, bb.y + this.data.promptObject.pos.y);
            ctx.rotate(this.data.promptObject.angle);
            const invHalf = -this.data.promptObject.size / 2;
            if(this.data.promptObject.showCutDiagram) {
                // draw art under the cut diagram
                ctx.save()
                ctx.beginPath()
                ctx.rect(invHalf, invHalf*.666, this.data.promptObject.size, bb.h)
                ctx.clip();
                ctx.drawImage(this.data.promptObject.art, invHalf, invHalf, this.data.promptObject.size, this.data.promptObject.size);
                ctx.restore();
                
                // draw the cut art behind the scissors
                ctx.save();
                ctx.beginPath();
                ctx.rect(invHalf, invHalf, this.data.promptObject.size*this.data.promptObject.cutDiagramProgress-(invHalf*0.21), this.data.promptObject.size*0.25);
                ctx.clip();
                ctx.drawImage(this.data.promptObject.cutArt, invHalf, invHalf, this.data.promptObject.size, this.data.promptObject.size);
                ctx.restore();

                // draw the normal art in front of the scissors
                ctx.save();
                ctx.beginPath();
                ctx.rect(invHalf+((this.data.promptObject.size*this.data.promptObject.cutDiagramProgress))-(invHalf*0.2), invHalf, bb.w, this.data.promptObject.size*0.25);
                ctx.fillStyle = "black";
                ctx.clip()
                ctx.drawImage(this.data.promptObject.art, invHalf, invHalf, this.data.promptObject.size, this.data.promptObject.size);
                ctx.restore();
                
                // draw the scissors and path
                ctx.save();
                ctx.beginPath()
                ctx.rect(invHalf+((this.data.promptObject.size*this.data.promptObject.cutDiagramProgress))-(invHalf*0.2), invHalf, bb.w, bb.h*0.1);
                ctx.clip()
                ctx.drawImage(this.data.promptObject.cutDiagram[1], invHalf, invHalf, this.data.promptObject.size, this.data.promptObject.size);
                ctx.restore()

                ctx.rotate(this.data.promptObject.cutDiagramHueShift*0.005);
                ctx.drawImage(this.data.promptObject.cutDiagram[0], invHalf+((this.data.promptObject.size*this.data.promptObject.cutDiagramProgress)), invHalf, this.data.promptObject.size, this.data.promptObject.size);
            } else if(this.data.promptObject.forceCutArt) {
                ctx.save()
                ctx.beginPath()
                ctx.rect(invHalf, invHalf*.666, this.data.promptObject.size, bb.h)
                ctx.clip();
                ctx.drawImage(this.data.promptObject.art, invHalf, invHalf, this.data.promptObject.size, this.data.promptObject.size);
                ctx.restore();

                ctx.save();
                ctx.beginPath();
                ctx.rect(invHalf, invHalf, this.data.promptObject.size-(invHalf*0.21), this.data.promptObject.size*0.25);
                ctx.clip();
                ctx.drawImage(this.data.promptObject.cutArt, invHalf, invHalf, this.data.promptObject.size, this.data.promptObject.size);
                ctx.restore();
            } else {
                ctx.drawImage(this.data.promptObject.art, invHalf, invHalf, this.data.promptObject.size, this.data.promptObject.size);
            }
            ctx.restore();
        }

        this.allSprites.filter(s => s.scene == this.data.scene && s.layer == 101).forEach(s => s.render(ctx, bb, this));
        ctx.filter = `none`;

        if(!this.save.settings[Save.settings_index.HIDE_NOTIFICATIONS]) {
            if(this.save.settings[Save.settings_index.TRANSPARENT_NOTIFICATIONS]) ctx.globalAlpha = 0.5;
            const notifProperties = { "w": bb.w*0.3, "h": bb.h*0.1, "yPadding": bb.h*0.02, "xPadding": -bb.h*0.03 };
            this.data.notifications.forEach((n, i) => {        
                const now = performance.now();
    
                const enterT = Math.min((now - n.creationTime) / n.enterDuration, 1);
                const exitStart = n.endTime - n.exitDuration;
                const exitT = Math.max(0, Math.min((now - exitStart) / n.exitDuration, 1.5));
                const enter = easeOutBack(enterT);
                const exit = easeInBack(exitT);
    
                const targetX = (sceneData[this.data.scene].fullscreen ? window.innerWidth : (bb.x + bb.w)) - notifProperties.w + notifProperties.xPadding;
                const targetY = bb.y + notifProperties.yPadding * (i + 1) + notifProperties.h * i;
                const pos = Vector.two(targetX + (1 - enter) * notifProperties.w + exit * notifProperties.w, targetY);
    
                ctx.fillStyle = n.color ?? `rgba(255, 255, 255, 1)`;
                ctx.fillRect(pos.x, pos.y, notifProperties.w, notifProperties.h);
                ctx.strokeStyle = `rgba(0, 0, 0, 1)`;
                ctx.strokeRect(pos.x, pos.y, notifProperties.w, notifProperties.h);
    
                ctx.fillStyle = `rgba(0, 0, 0, 1)`;
                const font_sizes = (n.fontSizes ?? [0.1, 0.08]).map(s => s *= notifProperties.w);
                ctx.font = `${font_sizes[0]}px Jersey20`;
                ctx.fillText(n.title, pos.x+Math.floor(font_sizes[0]/3), pos.y+font_sizes[0])
                ctx.font = `${font_sizes[1]}px Jersey20`;
                ctx.fillStyle = `rgba(128, 128, 128, 1)`;
                ctx.fillText(n.subtitle, pos.x+Math.floor(font_sizes[0]/3), pos.y+notifProperties.h-(font_sizes[1]/2))
            });
            ctx.globalAlpha = 1;
        }

        if(!sceneData[this.data.scene].fullscreen) {
            ctx.clearRect(0, 0, ctx.canvas.width, bb.y);
            ctx.clearRect(0, bb.y + bb.h, ctx.canvas.width, ctx.canvas.height);
            ctx.clearRect(0, bb.y, bb.x, bb.h);
            ctx.clearRect(bb.x + bb.w, bb.y, ctx.canvas.width, bb.h);
        }

        this.allSprites.filter(s => s.scene == this.data.scene && s.layer == 102).forEach(s => s.render(ctx, bb, this));

        this.screenEffects.forEach(e => {
            switch(e.type) {
                case "fadeOutIn": {
                    const elapsed = e.updateTime - e.startTime;
        
                    let alpha = 0;
        
                    if(elapsed < e.fadeOutTime) {
                        alpha = elapsed / e.fadeOutTime;
                    } else if(elapsed < e.fadeOutTime + e.blackTime) {
                        alpha = 1;
                    } else {
                        const fadeBackElapsed = elapsed - (e.fadeOutTime + e.blackTime);
                        alpha = 1 - (fadeBackElapsed / e.fadeInTime);
                    }
        
                    this.ctx.save(); 
                    this.ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
                    this.ctx.fillStyle = "black";
                    this.ctx.fillRect(0, 0, this.ctx.canvas.width, this.ctx.canvas.height);
                    this.ctx.restore();
                    break;
                }
            }
        });

        const version_size = (parseInt(ctx.canvas.width) + parseInt(ctx.canvas.height)) * Engine.VERSION_OVERLAY_SIZE;
        ctx.font = `${version_size}px Jersey20`;
        ctx.fillStyle = `rgba(${!sceneData[this.data.scene].fullscreen ? "255, 255, 255" : "45, 45, 45"}, ${sceneData[this.data.scene].fullscreen ? Engine.VERSION_OVERLAY_OPACITY * 3 : Engine.VERSION_OVERLAY_OPACITY})`;
        ctx.fillText(Engine.VERSION_TEXT, 10, ctx.canvas.height-10);
        if(this.data.save_information != null) ctx.fillText(`save ${this.save.settings[11] ? "C" : "L"}${this.data.save_information.selected_slot+1}`, 10, ctx.canvas.height-(version_size*2))
        
        /*ctx.font = `${version_size*1.25}px Jersey20`;
        if(this.arcade_game.active) ctx.fillText(`in the arcade`, 10, ctx.canvas.height-(version_size*4))*/

        if(this.data.showClickboxes) {
            sceneData[this.data.scene].clickboxes.filter(c => c.active).forEach(c => {
                c.render(ctx, bb)
            })

            this.globalClickboxes.filter(c => c.active).forEach(c => {
                ctx.filter = "hue-rotate(180deg)"
                c.render(ctx, bb)
                ctx.filter = "none";
            })
        }
    }

    async onClick() {
        const bounds = this.getBoundingBox();

        this.increaseClickCounter();

        if(this.mouse.pos.x > bounds.x && this.mouse.pos.x < (bounds.w+bounds.x) && !this.data.promptObject.active) {
            const mousePos = this.mouse.pos.sub(bounds.x, bounds.y);
            const cursor_vertices = getSquareAsVertices(this.mouse.pos, 10, 0);
            let has_clicked = false;
            this.physics.simulation.physicsObjects.forEach(o => {
                if(has_clicked) return;
                const pos = o.pos.xyAdd(bounds.x, bounds.y);
                const info = Maths.SAT(pos.x, pos.y, mousePos.x, mousePos.y, getSquareAsVertices(pos, o.size, o.angle), cursor_vertices);
                if(info) {
                    if(o.onclick == null) this.physics.simulation.physicsObjects.splice(this.physics.simulation.physicsObjects.indexOf(o), 1);
                    else o.onclick()
                    has_clicked = true;
                }
            })
            if(has_clicked) {
                this.dirt.simulation.mousePressed = false;
                return;
            }
        }

        if(this.data.dialogue.active) { await this.progressDialogue(); return; }
        if(this.data.blockClickboxes) return;
        if(!this.data.hands.active) {
            sceneData[this.data.scene].clickboxes.concat(this.globalClickboxes).filter(c => c.active).forEach(c => {
                const bb = c.getBounds(bounds);
                if(Maths.rectRect(this.mouse.pos.x-5, this.mouse.pos.y-5, this.mouse.w, this.mouse.h, bb.x, bb.y, bb.w, bb.h)) {
                    c.onclick(this);
                    if(c.movable) {
                        if(c.cursor == "grab") c.withCursorStyle("grabbing");
                        this.data.heldClickbox = c;
                        this.data.heldClickboxOffset = this.mouse.pos.xySub(bb.x, bb.y);
                    }
                }
            });
        } else if(!this.data.promptObject.active) {
            this.globalClickboxes.filter(c => c.active).forEach(c => {
                const bb = c.getBounds(bounds);
                if(Maths.rectRect(this.mouse.pos.x-5, this.mouse.pos.y-5, this.mouse.w, this.mouse.h, bb.x, bb.y, bb.w, bb.h)) {
                    c.onclick(this);
                    if(c.movable) {
                        if(c.cursor == "grab") c.withCursorStyle("grabbing");
                        this.data.heldClickbox = c;
                        this.data.heldClickboxOffset = this.mouse.pos.xySub(bb.x, bb.y)
                    }
                }
            });
        }
        this.globalClickboxes.filter(c => c.active && c.important).forEach(c => {
            const bb = c.getBounds(bounds);
            if(Maths.rectRect(this.mouse.pos.x-5, this.mouse.pos.y-5, this.mouse.w, this.mouse.h, bb.x, bb.y, bb.w, bb.h)) {
                c.onclick(this);
                if(c.movable) {
                    if(c.cursor == "grab") c.withCursorStyle("grabbing");
                    this.data.heldClickbox = c;
                    this.data.heldClickboxOffset = this.mouse.pos.xySub(bb.x, bb.y)
                }
            }
        });

        if(this.data.promptObject.active && this.data.promptObject.canExit) {
            const mousePos = this.mouse.pos.xySub(bounds.x, bounds.y);
            const inside = Maths.rectRect(mousePos.x-5, mousePos.y-5, this.mouse.w, this.mouse.h, this.data.promptObject.pos.x-(this.data.promptObject.size/2), this.data.promptObject.pos.y-(this.data.promptObject.size/2), this.data.promptObject.size, this.data.promptObject.size)
            if(!inside) {
                this.data.promptObject.active = false;

                if(this.data.promptObject.onExit != null) this.data.promptObject.onExit();
            }
        }
    }
    onRelease() {
        const hc = this.data.heldClickbox;
        if(hc != null) {
            if(hc.extraData.releaseFn != null) hc.extraData.releaseFn();
            if(hc.cursor == "grabbing") hc.withCursorStyle("grab");
            this.data.heldClickbox = null;
        }
    }
    increaseClickCounter() {
        this.save.statistics.clicks += 1;
        switch(this.save.statistics.clicks) {
            case 100: {
                this.spawnNotification("baby clicka", "click 100 times", 5*1000, { "color": "rgba(252, 220, 92, 1)" }); break;
            }
            case 1000: {
                this.spawnNotification("adolescent clicka", "click 1000 times", 5*1000, { "color": "rgba(252, 220, 92, 1)" }); break;
            }
            case 5000: {
                this.spawnNotification("clicker college", "click 5000 times", 5*1000, { "color": "rgba(252, 220, 92, 1)" }); break;
            }
            case 10000: {
                this.spawnNotification("clicker deathbed", "click 10000 times", 5*1000, { "color": "rgba(252, 220, 92, 1)" }); break;
            }
            case 50000: {
                this.spawnNotification("clicker death", "click 50000 times", 5*1000, { "color": "rgba(252, 220, 92, 1)" }); break;
            }
            case 100000: {
                this.spawnNotification("clicker jesus", "click 100000 times", 5*1000, { "color": "rgba(252, 220, 92, 1)" }); break;
            }
        }
    }
    
    update(delta) {
        if(!delta) return;
        if(delta <= 0) {
            console.error(`delta[${delta}] cannot be smaller than 0`);
            return;
        }
        const bounds = this.getBoundingBox();

        if(!this.data.timePaused && !this.arcade_game.active) {
            this.data.time += delta * 1000;

            if(this.data.time >= this.data.dayLength) this.data.time %= this.data.dayLength;
            const percent = (this.data.time / this.data.dayLength) * 100;
        
            // modify bg for shadows
            let scene = 6;
            if(percent >= 15) scene = 1;
            if(percent >= 25) scene = 2;
            if(percent >= 42) scene = 3;
            if(percent >= 50) scene = 4;
            if(percent >= 55) scene = 5;
            if(percent >= 78) scene = 6;
        
            if(scene !== this.data.scenetime) this.setSceneTime(scene);

            if(this.save.settings[Save.settings_index.DO_CLOUDS]) {
                this.data.cloudTimer -= delta;
                if(this.data.cloudTimer < 0) {
                    this.spawnCloud()
                    this.data.cloudTimer = Math.floor(Math.random()*30);
                }
            };

            if(this.data.dialogue.active) this.data.dialogue.timer += delta;
            
        }
        this.save.statistics.playtime += delta;
        if(this.save.settings[Save.settings_index.DO_AUTOSAVES] && !this.data.haltAutosaves) {
            this.data.timeToNextAutosave -= delta;
            if(this.data.timeToNextAutosave < 0) {
                this.autosave();
                this.data.timeToNextAutosave = this.save.settings[Save.settings_index.AUTOSAVE_INTERVAL];
            }
        };

        this.updateEffects(delta);

        this.allSprites.filter(s => s.scene == this.data.scene).forEach(s => s.anim.update(delta, this));
        this.allSprites.forEach(s => s.extraData.updateFn(delta, this)); // todo: make this not run on every sprite ever?
        
        this.physics.simulation.physicsObjects.forEach(o => {
            if(bounds.h - o.pos.y < o.size*-1.1) this.physics.simulation.physicsObjects.splice(this.physics.simulation.physicsObjects.indexOf(o), 1)
        });

        if (this.data.promptObject.active) {
            switch(this.data.promptObject.mode) {
                case "ease": {
                    const center = Vector.two(bounds.w / 2, bounds.h / 2);
                    const start = this.data.promptObject.startPos;
                    const t = Math.min((performance.now() - this.data.promptObject.startTime) / 350, 1);
                    const ease = Math.pow(t, 5);
                    const settled = (performance.now() - this.data.promptObject.startTime) / 350 > 1.5;
                    
                    this.data.promptObject.pos.xySetIp(start.x + (center.x - start.x) * ease, start.y + (center.y - start.y) * ease);
                    this.data.promptObject.angle = this.data.promptObject.startAngle + (0 - this.data.promptObject.startAngle) * ease;
                    this.data.promptObject.size = this.data.promptObject.startSize + (this.data.promptObject.endSize - this.data.promptObject.startSize) * ease;
        
                    if(this.data.promptObject.showCutDiagram) {
                        if(this.data.promptObject.cutDiagramHueShift >= 1) this.data.promptObject.cutDiagramHueShiftFlag = false
                        if(this.data.promptObject.cutDiagramHueShift <= 0) this.data.promptObject.cutDiagramHueShiftFlag = true
                        this.data.promptObject.cutDiagramHueShift += this.data.promptObject.cutDiagramHueShiftFlag ? 0.02 : -0.02;
        
                        if(!settled) {
                            const invHalf = -(this.data.promptObject.size*0.95) / 2;
                            const newPos = Vector.two(
                                invHalf + this.data.promptObject.pos.x, 
                                invHalf + this.data.promptObject.pos.y
                            )
                            newPos.xyDivIp(bounds.w, bounds.h);
                            this.data.promptObject.cutDiagramClickbox.rect.pos.setIp(newPos);
                            this.data.promptObject.cutDiagramProgress = 0;
                        }
                    };
                    break;
                }
                case "gravity": {
                    if(!Number.isFinite(delta)) return;
                    
                    const grav = this.data.promptObject.gravity.sMul(delta);
                    this.data.promptObject.velocity.addIp(grav);
                    this.data.promptObject.pos.addIp(this.data.promptObject.velocity.sMul(delta));
                    const damping = Math.exp(-1 * delta);
                    
                    this.data.promptObject.velocity.sMulIp(damping);
                }
            }
        };

        const hc = this.data.heldClickbox
        if(hc != null) {
            if(hc.active == false) {
                this.data.heldClickbox = null;
                return;
            }
            const mx = (this.mouse.pos.x - this.data.heldClickboxOffset.x) - bounds.x;
            const my = (this.mouse.pos.y - this.data.heldClickboxOffset.y) - bounds.y;
            let nx, ny;

            if(hc.useAbsoluteCoordinates) {
                const cx = hc.useAbsoluteScaling ? hc.rect.w : hc.rect.w*bounds.w;
                const cy = hc.useAbsoluteScaling ? hc.rect.h : hc.rect.h*bounds.h;
                nx = clamp(mx + bounds.x, bounds.x, (bounds.x+bounds.w)-cx);
                ny = clamp(my + bounds.y, bounds.y, (bounds.y+bounds.h)-cy);
            } else {
                nx = clamp(mx / bounds.w, 0, 1-hc.rect.w);
                ny = clamp(my / bounds.h, 0, 1-hc.rect.h);   
            }
            if(hc.rect.pos.x < nx && hc.restricedAxies.positiveHorizontal) hc.rect.pos.x = nx; 
            else if(hc.rect.pos.x > nx && hc.restricedAxies.negativeHorizontal) hc.rect.pos.x = nx;

            if(hc.rect.pos.y < ny && hc.restricedAxies.positiveVertical) hc.rect.pos.y = ny; 
            else if(hc.rect.pos.y > ny && hc.restricedAxies.negativeVertical) hc.rect.pos.y = ny;

            if(hc.extraData.moveFn != null) hc.extraData.moveFn();
        }

        this.data.notifications.forEach(n => {
            n.lifetime -= (delta*1000);
            if(n.lifetime < 0) this.data.notifications.splice(this.data.notifications.indexOf(n), 1);
        });

        // cursor effects
        document.body.style.cursor = "default";
        if(!this.save.settings[Save.settings_index.DO_CURSOR_EFFECTS]) return;
        if(this.data.dialogue.active) {
            document.body.style.cursor = "pointer";
            return;
        }
        if(!this.data.hands.active) {
            if(!this.data.blockClickboxes) {
                let seen = []
                sceneData[this.data.scene].clickboxes.concat(this.globalClickboxes).filter(c => c.active).forEach(c => {
                    const bb = c.getBounds(bounds);
                    if(Maths.rectRect(this.mouse.pos.x-5, this.mouse.pos.y-5, this.mouse.w, this.mouse.h, bb.x, bb.y, bb.w, bb.h)) {
                        document.body.style.cursor = c.cursor;
                        if(c.extraData.hoverFn != null) c.extraData.hoverFn(this)
                        if(!this.data.currentClickboxes.includes(c.id)) this.data.currentClickboxes.push(c.id);
                        seen.push(c.id);
                    }
                }); 
                sceneData[this.data.scene].clickboxes.concat(this.globalClickboxes).filter(c => c.active && !seen.includes(c.id) && this.data.currentClickboxes.includes(c.id)).forEach(c => {
                    this.data.currentClickboxes.splice(this.data.currentClickboxes.indexOf(c.id), 1);
                    if(c.extraData.exitFn != null) c.extraData.exitFn(this)
                });
            }
            //if(!d.stopgo) this.spriteMap.stopgo.anim.resetAndChangeAnim("idle")
        } else if(!this.data.promptObject.active) {
            if(!this.data.blockClickboxes) {
                this.globalClickboxes.filter(c => c.active).forEach(c => {
                    const bb = c.getBounds(bounds);
                    if(Maths.rectRect(this.mouse.pos.x-5, this.mouse.pos.y-5, this.mouse.w, this.mouse.h, bb.x, bb.y, bb.w, bb.h)) {
                        document.body.style.cursor = c.cursor;
                    }
                });
            }

            const cursor_vertices = getSquareAsVertices(this.mouse.pos, 10, 0);
            const mousePos = this.mouse.pos.sub(bounds.x, bounds.y);
            if(mousePos.x < 0 || mousePos.x > bounds.w) return
            this.physics.simulation.physicsObjects.forEach(o => {
                const pos = o.pos.xyAdd(bounds.x, bounds.y);
                const info = Maths.SAT(pos.x, pos.y, mousePos.x, mousePos.y, getSquareAsVertices(pos, o.size, o.angle), cursor_vertices);
                if(info) {
                    document.body.style.cursor = "pointer";
                }
            })
        }
        if(this.dirt.simulation.mousePressed && this.data.hands.active && !this.data.cursorPlant.active) {
            if(
                (this.mouse.pos.y-bounds.y) / bounds.h < 0.65 && 
                this.mouse.pos.x > bounds.x && this.mouse.pos.y > bounds.y &&
                this.mouse.pos.x < bounds.x+bounds.w && this.mouse.pos.y < bounds.y+bounds.h
            ) document.body.style.cursor = "none"
        }

        this.globalClickboxes.filter(c => c.active && c.important).forEach(c => {
            const bb = c.getBounds(bounds);
            if(Maths.rectRect(this.mouse.pos.x-5, this.mouse.pos.y-5, this.mouse.w, this.mouse.h, bb.x, bb.y, bb.w, bb.h)) {
                document.body.style.cursor = c.cursor;
            }
        });

        if(this.data.tempCursor.cursor != null) {
            this.data.tempCursor.time -= delta;
            if(this.data.tempCursor.time <= 0) this.data.tempCursor.cursor = null;

            document.body.style.cursor = this.data.tempCursor.cursor;
        }
    }

    resetLocal() {
        this.allSprites.filter(s => s.extraData.cloud).forEach(s => this.allSprites.splice(this.allSprites.indexOf(s)));
        this.data.notifications = new Array();
        this.physics.simulation.physicsObjects = new Array();
    }

    // save functions
    uploadLocalSave(time) {
        return new Promise(async (resolve, reject) => {
            await this.refreshSaveInformation();
            const data = await this.save.serialize(this);
            const transaction = this.data.localDB.transaction("saves", "readwrite");
            const objectStore = transaction.objectStore("saves")
            const req = objectStore.put({
                "slot": this.data.save_information.selected_slot,
                "data": data,
                "time": time
            });

            req.onsuccess = () => {
                this.refreshSaveInformation();
                resolve();
            }

            req.onerror = (err) => {
                console.log(err)
                reject(err);
            }
        })
    }
    uploadCloudSave(time) {
        return new Promise(async (resolve, reject) => {
            try {
                const user = JSON.parse(window.localStorage.getItem("user"));
                await fetch(getApiLink("/garden/saves/set"), {
                    method: "POST",
                    body: JSON.stringify({
                        "name": user.account.name,
                        "pass": user.account.pass,
                        "save": await this.save.serialize(this),
                        "time": time
                    })
                });
                await this.refreshSaveInformation();
                resolve();
            } catch (err) { reject(err) }
        })
    }
    uploadSaveData() {
        return new Promise(async (resolve, reject) => {
            const time = Date.now();
            try {
                if(window.localStorage.getItem("garden_doLocalSaving")) { // the orders need to be correct so the overwrite menu doesn't show up
                    // saving feels snappier when on main if not awaited
                    this.uploadCloudSave(time).catch((err) => { console.warn(`unable to sync local save to cloud, probably playing offline. \nerror: ${err}`) })
                    await this.uploadLocalSave(time);
                } else {
                    await this.uploadLocalSave(time);
                    await this.uploadCloudSave(time);
                }
                
                resolve();
            } catch (err) {
                reject(err)
            }
            
        })
    }

    async downloadLocalSave(supressNotifications=false) {
        const data = await this.save.serialize(this);
        downloadBlob(data, `(${new Date().toLocaleDateString()})_gardenslot${this.data.save_information.selected_slot}.${Engine.SAVE_EXTENSION}`, "text/plain");
        if(!supressNotifications) this.spawnNotification("downloaded save", `keep it safe!`, 5*1000, { "color": "rgba(255, 255, 255, 1)"});
    }
    async importLocalSave() {
        let f = await pickFile();
        if(f == null) return;
        let data = await f.text();
        this.save = await Save.fromSerialized(data);

        this.data.importedLocalSave = true;
        this.data.haltAutosaves = true;

        this.swapScenes("garden", async () => {
            this.resetLocal();
            await this.save.refreshValuesInEngine(this);
            this.spawnNotification("imported save", `no save scumming!`, 3*1000, { "color": "rgba(255, 255, 255, 1)"});
        })
    }

    fetchSaveData() {
        return new Promise(async (resolve, reject) => {
            if(window.localStorage.getItem("garden_doLocalSaving")) {
                const transaction = this.data.localDB.transaction("saves", "readonly");
                const objectStore = transaction.objectStore("saves")
                const req = objectStore.get(parseInt(window.localStorage.getItem("garden_selectedSlot") ?? "0"));
    
                req.onsuccess = () => {
                    if(req.result == null) resolve(null);
                    else resolve(req.result.data);
                }
    
                req.onerror = (err) => {
                    console.error(err)
                    reject(null);
                }
            } else {
                try {
                    const user = JSON.parse(window.localStorage.getItem("user"));
                    const req = await fetch(getApiLink("/garden/saves/get"), {
                        method: "POST",
                        body: JSON.stringify({
                            "name": user.account.name,
                            "pass": user.account.pass
                        })
                    });
        
                    const t = await req.json();
                    if(!t) resolve(null);
                    resolve(t.data);
                } catch { console.log("bruh"); resolve(null); }
            }
        })
    }
    async refreshSave() {
        const save_data = await this.fetchSaveData();
        this.resetLocal();
        this.spawnNotification("welcome to the beta", `please send feedback`, 6*1000, { "color": "rgba(102, 205, 170, 1)"});
        if(save_data != null) {
            this.save = await Save.fromSerialized(save_data);
            await this.save.refreshValuesInEngine(this);
            await this.arcadeInit();
        }
        else {
            this.save = new Save();
            console.log("fresh save");
            this.spawnNotification("welcome to hell", "first join the game", 5*1000, { "color": "rgba(252, 220, 92, 1)" })
            await this.save.refreshValuesInEngine(this);
            await this.arcadeInit();
            await this.uploadSaveData();
        }
        await this.refreshSaveInformation();
    }

    getLocalSaveInformation() {
        return new Promise(async (resolve, reject) => {
            const transaction = this.data.localDB.transaction("saves", "readonly");
            const objectStore = transaction.objectStore("saves");
            let saves = [
                objectStore.get(0),
                objectStore.get(1),
                objectStore.get(2)
            ]
            await asyncIDBwaitForTransactionCompletion(transaction);
            saves = saves.map(s => s.result);
            resolve({
                "saves": [
                    {
                        "exists": saves[0] != undefined,
                        "time": saves[0] != undefined ? saves[0].time : null
                    },
                    {
                        "exists": saves[1] != undefined,
                        "time": saves[1] != undefined ? saves[1].time : null
                    },
                    {
                        "exists": saves[2] != undefined,
                        "time": saves[2] != undefined ? saves[2].time : null
                    }
                ],
                "selected_slot": parseInt(window.localStorage.getItem("garden_selectedSlot") ?? "0")
            });
        });
    }
    getCloudSaveInformation() {
        return new Promise(async (resolve, reject) => {
            const user = JSON.parse(window.localStorage.getItem("user"));
            const req = await fetch(getApiLink("/garden/saves/list"), {
                method: "POST",
                body: JSON.stringify({
                    "name": user.account.name,
                    "pass": user.account.pass
                })
            });
            const json = await req.json();
            resolve(json);
        })
    }
    refreshSaveInformation() {
        return new Promise(async (resolve, reject) => {
            if(!window.localStorage.getItem("garden_doLocalSaving")) {
                this.data.save_information = await this.getCloudSaveInformation();
                resolve();
            }
            else {
                this.data.save_information = await this.getLocalSaveInformation();
                resolve();
            }
        })
    }

    swapSave(slot) {
        return new Promise(async (resolve, reject) => {
            window.localStorage.setItem("garden_selectedSlot", slot)
            if(window.localStorage.getItem("garden_doLocalSaving")) resolve();

            const user = JSON.parse(window.localStorage.getItem("user"));
            await fetch(getApiLink("/garden/saves/setSlot"), {
                method: "POST",
                body: JSON.stringify({
                    "name": user.account.name,
                    "pass": user.account.pass,
                    "save_slot": slot
                })
            });
            resolve();
            
        })
    }

    wipeCloudSave(slot) {
        return new Promise(async (resolve, reject) => {
            const user = JSON.parse(window.localStorage.getItem("user"));
            const req = await fetch(getApiLink("/garden/saves/wipe"), {
                method: "POST",
                body: JSON.stringify({
                    "name": user.account.name,
                    "pass": user.account.pass,
                    "slot": slot
                })
            });
            const json = await req.json();

            resolve(json.remaining_saves)
        })
    }
    wipeLocalSave(slot) {
        return new Promise(async (resolve, reject) => {
            const transaction = this.data.localDB.transaction("saves", "readwrite");
            const objectStore = transaction.objectStore("saves")
            const req = objectStore.delete(slot);

            req.onsuccess = async () => {
                const si = await this.getLocalSaveInformation();
                const remaining_saves = si.saves.filter(s => s.exists).map(s => si.saves.indexOf(s));
                resolve(remaining_saves)
            }

            req.onerror = (err) => {
                console.error(err)
                reject(null);
            };
        })
    }
    wipeSave(slot) {
        return new Promise(async (resolve, reject) => {
            let remaining_saves = null;
            if(!window.localStorage.getItem("garden_doLocalSaving")) remaining_saves = await this.wipeCloudSave(slot);
            else remaining_saves = await this.wipeLocalSave(slot);
            
            let next_save = null;
            if(remaining_saves.length == 0) next_save = this.data.save_information.selected_slot;
            else next_save = remaining_saves.sort()[0];

            resolve(next_save);
        })
    }

    setLocalSavingVariables(flag) {
        if(flag) {
            window.localStorage.setItem("garden_selectedSlot", this.data.save_information.selected_slot);
            window.localStorage.setItem("garden_doLocalSaving", true);
        } else {
            window.localStorage.removeItem("garden_selectedSlot");
            window.localStorage.removeItem("garden_doLocalSaving");
        }
    }
    async initIndexedDB() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open("gardenDB", 1);
            request.onerror = (err) => {
                console.error(`problem opening indexedDB: ${err}`)
                reject();
            };
            request.onsuccess = (event) => {
                this.data.localDB = event.target.result;
                this.data.localDB.onerror = (event) => { console.error(`garden local indexeddb error: ${event.target.error?.message}`) };
                resolve();
            };
            request.onupgradeneeded = (event) => {
                console.log("initializing indexeddb for the first time")
                const db = event.target.result;
            
                db.createObjectStore("saves", { keyPath: "slot" });
            };
        })
        
    }
}

const canvas = document.getElementById("canvas");
canvas.width = window.innerWidth;
canvas.height = window.innerHeight;
const ctx = canvas.getContext("2d");

const engine = new Engine(ctx);
await engine.run();

setInterval(async () => { await disabledCheck() }, 10000);