/**
 * author thebadlorax
 * created on 06-05-2026-10h-52m
 * github: https://github.com/thebadlorax
 * copyright 2026
*/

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