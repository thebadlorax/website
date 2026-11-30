/**
 * author thebadlorax
 * created on 06-05-2026-10h-52m
 * github: https://github.com/thebadlorax
 * copyright 2026
*/

export class Keyboard {
    _keys = {};
    _key_functions = {};
    mouseX = 0; mouseY = 0;
    constructor(ac) {
        this.ac = ac;
        document.addEventListener("mousemove", e => {
            this.mouseX = e.clientX; this.mouseY = e.clientY;
        }, { signal: ac.signal })
        window.addEventListener('keydown', this._onKeyDown.bind(this), { signal: ac.signal });
        window.addEventListener('keyup', this._onKeyUp.bind(this), { signal: ac.signal });

        window.addEventListener("blur", () => {
            for (const key in this._keys) {
                this._keys[key] = false;
            }
        }, { signal: ac.signal });

        document.addEventListener("visibilitychange", () => {
            if (document.hidden) {
                for (const key in this._keys) {
                    this._keys[key] = false;
                }
            }
        }, { signal: ac.signal });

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
        if (keyCode in this._keys) {
            event.preventDefault();
            this._keys[keyCode] = true;
            if(this._key_functions[keyCode] != undefined) this._key_functions[keyCode]();
        }
    };

    _onKeyUp(event) {
        var keyCode = event.code;
        if (keyCode in this._keys) {
            event.preventDefault();
            this._keys[keyCode] = false;
        }

        if (keyCode === "MetaLeft" || keyCode === "MetaRight") {
            for (const key in this._keys) {
                if (key !== "MetaLeft" && key !== "MetaRight") {
                    this._keys[key] = false;
                }
            }
        }
    };

    isDown(keyCode) {
        if (!(keyCode in this._keys)) {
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

export class Keybinds {
    static DEFAULT_KEYBINDS = [
        {
            "id": "walkLeft",
            "name": "Walk Left",
            "bind": {
                "name": "a",
                "code": "KeyA"
            }
        },
        {
            "id": "walkRight",
            "name": "Walk Right",
            "bind": {
                "name": "d",
                "code": "KeyD"
            }
        },
        {
            "id": "walkUp",
            "name": "Walk Up",
            "bind": {
                "name": "w",
                "code": "KeyW"
            }
        },
        {
            "id": "walkDown",
            "name": "Walk Down",
            "bind": {
                "name": "s",
                "code": "KeyS"
            }
        },
        {
            "id": "sprint",
            "name": "Sprint",
            "bind": {
                "name": "Shift",
                "code": "ShiftLeft"
            }
        },
        {
            "id": "active1",
            "name": "Active 1",
            "bind": {
                "name": "Shift",
                "code": "ShiftLeft"
            }
        },
        {
            "id": "active2",
            "name": "Active 2",
            "bind": {
                "name": "Tab",
                "code": "Tab"
            }
        },
        {
            "id": "active3",
            "name": "Active 3",
            "bind": {
                "name": "Space",
                "code": "Space"
            }
        },
        {
            "id": "activateLevelEditor",
            "name": "Activate Level Editor",
            "bind": {
                "name": "m",
                "code": "KeyM"
            }
        },
        {
            "id": "showGrid",
            "name": "Show Tile Grid (hold)",
            "bind": {
                "name": "g",
                "code": "KeyG"
            }
        },
        {
            "id": "openInventory",
            "name": "Open Inventory",
            "bind": {
                "name": "Tab",
                "code": "Tab"
            }
        },
    ];

    constructor(data, settings) {
        this.binds = data || {}
        if(Object.keys(data) <= 0) {
            this.binds = Keybinds.DEFAULT_KEYBINDS
        }
        this.settings = settings;
    }

    async reset() {
        this.binds = Keybinds.DEFAULT_KEYBINDS;
        this.settings.settings.binds = this.binds;
        await this.settings.updateStorage();
    }

    getBind(id) {
        const b = this.binds.find(b => b.id == id)
        if(!b) {
            this.settings._fullReset();
        }
        return b;
    }

    async updateStorage() {
        this.settings.settings.binds = this.binds;
        await this.settings.updateStorage();
    }

    async updateBind(id, name, code) {
        this.binds[this.binds.indexOf(this.binds.find(b => b.id == id))].bind = {
            "name": name,
            "code": code
        };
        await this.updateStorage();
    }
}