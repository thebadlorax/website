/**
 * author thebadlorax
 * github: https://github.com/thebadlorax
 * copyright 2026
*/

export class Keyboard {
    _keys = {};
    _key_functions = {};
    mouseX = 0; mouseY = 0;

    constructor(ac=null) {
        if(ac == null) this.ac = new AbortController();
        else this.ac = ac;
        document.addEventListener("mousemove", e => { this.mouseX = e.clientX; this.mouseY = e.clientY }, { signal: this.ac.signal })
        window.addEventListener('keydown', this._onKeyDown.bind(this), { signal: this.ac.signal });
        window.addEventListener('keyup', this._onKeyUp.bind(this), { signal: this.ac.signal });

        window.addEventListener("blur", () => {
            for (const key in this._keys) this._keys[key] = false;
        }, { signal: this.ac.signal });

        document.addEventListener("visibilitychange", () => {
            if (document.hidden) {
                for (const key in this._keys) this._keys[key] = false;
            }
        }, { signal: this.ac.signal });

        this.waiting = false;
    };

    unbindEvents() { this.ac.abort() }

    listenForEvents(keys) { keys.forEach(function (key) { this._keys[key] = false }.bind(this)) };

    setFunctionOnKeyPress(key, fn) { this._key_functions[key] = fn }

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
        if (!(keyCode in this._keys)) throw new Error('Keycode ' + keyCode + ' is not being listened to');
        return this._keys[keyCode];
    }

    waitForKeyPress() {
        const toggle = () => { this.waiting = false }
        this.waiting = true;
        return new Promise(resolve => {
            function handler(event) {
                window.removeEventListener("keydown", handler);
                toggle(); resolve(event);
            }
    
            window.addEventListener("keydown", handler);
        });
    }
}