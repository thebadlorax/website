/**
 * author thebadlorax
 * github: https://github.com/thebadlorax
 * copyright 2026
*/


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

const PacketType = {
    TEST: 0
}
class AbstractPacket {
    constructor(type) { this.type = type; }

    getPayload() {};
    toBuffer() {
        const payload = this.getPayload();

        const buffer = new ArrayBuffer(1 + payload.byteLength);
        const view = new Uint8Array(buffer);

        view[0] = this.type;
        view.set(payload, 1);

        return buffer;
    }
}
class TestPacket extends AbstractPacket {
    constructor(message) {
        super(PacketType.TEST);
        this.message = message;
    }

    getPayload() {
        const writer = new DataWriter()

        writer.writeString(this.message)

        return writer.toUint8Array()
    }
}