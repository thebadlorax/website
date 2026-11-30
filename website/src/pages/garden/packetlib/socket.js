/**
 * author thebadlorax
 * github: https://github.com/thebadlorax
 * copyright 2026
*/

class SocketConnection {
    constructor(path) {
        this.path = location.host.includes("66.65.25.15") ? 
            `${location.protocol}//${location.host}/subdomain=api${path}` : 
            `${location.protocol}//api.${location.host}${path}`;
        this.ws = null;
        this.onMessage = (msg) => {};
    }
    open(onOpen=()=>{}) {
        this.ws = new WebSocket(this.path);
        this.ws.binaryType = "arraybuffer";
        this.ws.addEventListener("message", (msg) => { this.onMessage(msg.data) });
        this.ws.addEventListener("open", onOpen);
    }

    sendPacket(packet) { this.sendRaw(packet.toBuffer()) }
    sendRaw(data)      { this.ws.send(data) }
}