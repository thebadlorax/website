/**
 * author thebadlorax
 * github: https://github.com/thebadlorax
 * copyright 2026
*/

// lots of help was taken from https://github.com/toji/gl-matrix, as i don't know that much about matrix optimizations and these really need to perform,
// though every line in here was written (or at least transcribed) by hand by me ♡

export class mat {
    static EPSILON = 0.000001;
    static ARRAY_TYPE = typeof Float32Array !== "undefined" ? Float32Array : Array; // apparently some js runtimes don't have float32 lmfao

    static DEGREE = Math.PI / 180;
    static RADIAN = 180 / Math.PI;
    static toRadian(a) { return a * mat.DEGREE }
    static toDegree(a) { return a * mat.RADIAN }
}

export class mat2 {
    constructor() { throw new Error("what the fuck are you doing") }

    static create() {
        const a = new mat.ARRAY_TYPE(4);
        mat2.identity(a);
        return a;
    }

    static clone(a) {
        const out = new mat.ARRAY_TYPE(4);
        out[0] = a[0];
        out[1] = a[1];
        out[2] = a[2];
        out[3] = a[3];
        return out;
    }

    static copy(out, a) {
        out[0] = a[0];
        out[1] = a[1];
        out[2] = a[2];
        out[3] = a[3];
        return out;
    }

    static identity(out) {
        out[0] = 1;
        out[1] = 0;
        out[2] = 0;
        out[3] = 1;
        return out;
    }

    static fromValues(m00, m01, m10, m11) {
        const out = new mat.ARRAY_TYPE(4);
        out[0] = m00;
        out[1] = m01;
        out[2] = m10;
        out[3] = m11;
        return out;
    }

    static set(out, m00, m01, m10, m11) {
        out[0] = m00;
        out[1] = m01;
        out[2] = m10;
        out[3] = m11;
        return out;
    }

    static transpose(out, a) {
        if(out === a) { // optimization?
            const a1 = a[1];
            out[1] = a[2];
            out[2] = a1;
        } else {
            out[0] = a[0];
            out[1] = a[2];
            out[2] = a[1];
            out[3] = a[3];
        }

        return out;
    }

    static invert(out, a) {
        const a0 = a[0];
        const a1 = a[1];
        const a2 = a[2];
        const a3 = a[3];

        const det = mat2.determinant(a);
        if(!det) return null;
        det = 1.0/det;

        out[0] = a3 * det;
        out[1] = -a1 * det;
        out[2] = -a2 * det;
        out[3] = a0 * det;

        return out;
    }

    static adjoint(out, a) {
        const a0 = a[0]
        out[0] = a[3];
        out[1] = -a[1];
        out[2] = -a[2];
        out[3] = a0;

        return out;
    }

    static determinant(a) { return a[0] * a[3] - a[2] * a[1] }

    static multiply(out, a, b) {
        const a0 = a[0];
        const a1 = a[1];
        const a2 = a[2];
        const a3 = a[3];

        const b0 = b[0];
        const b1 = b[1];
        const b2 = b[2];
        const b3 = b[3];

        out[0] = a0 * b0 + a2 * b1;
        out[1] = a1 * b0 + a3 * b1;
        out[2] = a0 * b2 + a2 * b3;
        out[3] = a1 * b2 + a3 * b3;

        return out;
    }
    static mul = mat2.multiply; // alias

    static add(out, a, b) {
        out[0] = a[0] + b[0];
        out[1] = a[1] + b[1];
        out[2] = a[2] + b[2];
        out[3] = a[3] + b[3];

        return out;
    }

    static subtract(out, a, b) {
        out[0] = a[0] - b[0];
        out[1] = a[1] - b[1];
        out[2] = a[2] - b[2];
        out[3] = a[3] - b[3];
        
        return out;
    }
    static sub = mat2.subtract; // alias

    static multiplyScalar(out, a, b) {
        out[0] = a[0] * b;
        out[1] = a[1] * b;
        out[2] = a[2] * b;
        out[3] = a[3] * b;
        
        return out;
    }

    static multiplyScalarAndAdd(out, a, b, scale) {
        out[0] = a[0] + b[0] * scale;
        out[1] = a[1] + b[1] * scale;
        out[2] = a[2] + b[2] * scale;
        out[3] = a[3] + b[3] * scale;
        
        return out;
    }

    static rotate(out, a, rad) {
        const a0 = a[0];
        const a1 = a[1];
        const a2 = a[2];
        const a3 = a[3];

        const sin = Math.sin(rad);
        const cos = Math.cos(rad);

        out[0] = a0 * cos + a2 * sin;
        out[1] = a1 * cos + a3 * sin;
        out[2] = a0 * -sin + a2 * cos;
        out[3] = a1 * -sin + a3 * cos;

        return out;
    }
    static fromRotation(out, rad) {
        const sin = Math.sin(rad);
        const cos = Math.cos(rad);

        out[0] = cos;
        out[1] = sin;
        out[2] = -sin;
        out[3] = cos;

        return out;
    }

    static scale(out, a, v) {
        const a0 = a[0];
        const a1 = a[1];
        const a2 = a[2];
        const a3 = a[3];

        const v0 = v.x;
        const v1 = v.y;

        out[0] = a0 * v0;
        out[1] = a1 * v0;
        out[2] = a2 * v1;
        out[3] = a3 * v1;

        return out;
    }
    static fromScaling(out, v) {
        out[0] = v.x;
        out[1] = 0;
        out[2] = 0;
        out[3] = v.y;

        return out;
    }

    static frob(a) { return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2] + a[3] * a[3]) } // kinda like a sqrt, frobenius norm, app i need it

    static LDU(L, D, U, a) { // this is some fucked up shit idk when you would use this but app it's useful
        L[2] = a[2] / a[0];
        U[0] = a[0];
        U[1] = a[1];
        U[3] = a[3] - L[2] * U[1];

        return [L, D, U];
    }

    static equals(a, b) {
        const a0 = a[0];
        const a1 = a[1];
        const a2 = a[2];
        const a3 = a[3];

        const b0 = b[0];
        const b1 = b[1];
        const b2 = b[2];
        const b3 = b[3];

        return (
            Math.abs(a0 - b0) <= mat.EPSILON * Math.max(1.0, Math.abs(a0), Math.abs(b0)) &&
            Math.abs(a1 - b1) <= mat.EPSILON * Math.max(1.0, Math.abs(a1), Math.abs(b1)) &&
            Math.abs(a2 - b2) <= mat.EPSILON * Math.max(1.0, Math.abs(a2), Math.abs(b2)) &&
            Math.abs(a3 - b3) <= mat.EPSILON * Math.max(1.0, Math.abs(a3), Math.abs(b3))
        );
    }
    static exactEquals(a, b) { return a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3] }

    static toString(a) { return `mat2(${a[0]}, ${a[1]}, ${a[2]}, ${a[3]})` }
}

export class mat4 {
    constructor() { throw new Error("what the fuck are you doing") }

    static create() {
        const a = new mat.ARRAY_TYPE(16);
        mat4.identity(a);
        return a;
    }

    static clone(a) {
        const out = new mat.ARRAY_TYPE(4);
        out[0]  = a[0];
        out[1]  = a[1];
        out[2]  = a[2];
        out[3]  = a[3];
        out[4]  = a[4];
        out[5]  = a[5];
        out[6]  = a[6];
        out[7]  = a[7];
        out[8]  = a[8];
        out[9]  = a[9];
        out[10] = a[10];
        out[11] = a[11];
        out[12] = a[12];
        out[13] = a[13];
        out[14] = a[14];
        out[15] = a[15];

        return out;
    }

    static copy(out, a) {
        out[0]  = a[0];
        out[1]  = a[1];
        out[2]  = a[2];
        out[3]  = a[3];
        out[4]  = a[4];
        out[5]  = a[5];
        out[6]  = a[6];
        out[7]  = a[7];
        out[8]  = a[8];
        out[9]  = a[9];
        out[10] = a[10];
        out[11] = a[11];
        out[12] = a[12];
        out[13] = a[13];
        out[14] = a[14];
        out[15] = a[15];

        return out;
    }

    static identity(out) {
        out[0]  = 1;
        out[1]  = 0;
        out[2]  = 0;
        out[3]  = 0;
        out[4]  = 0;
        out[5]  = 1;
        out[6]  = 0;
        out[7]  = 0;
        out[8]  = 0;
        out[9]  = 0;
        out[10] = 1;
        out[11] = 0;
        out[12] = 0;
        out[13] = 0;
        out[14] = 0;
        out[15] = 1;

        return out;
    }

    static fromValues(
        m00, m01, m02, m03,
        m10, m11, m12, m13,
        m20, m21, m22, m23,
        m30, m31, m32, m33
    ) {
        const out = new mat.ARRAY_TYPE(16);
        out[0]  = m00;
        out[1]  = m01;
        out[2]  = m02;
        out[3]  = m03;
        out[4]  = m10;
        out[5]  = m11;
        out[6]  = m12;
        out[7]  = m13;
        out[8]  = m20;
        out[9]  = m21;
        out[10] = m22;
        out[11] = m23;
        out[12] = m30;
        out[13] = m31;
        out[14] = m32;
        out[15] = m33;

        return out;
    }

    static set(
        m00, m01, m02, m03,
        m10, m11, m12, m13,
        m20, m21, m22, m23,
        m30, m31, m32, m33
    ) {
        out[0]  = m00;
        out[1]  = m01;
        out[2]  = m02;
        out[3]  = m03;
        out[4]  = m10;
        out[5]  = m11;
        out[6]  = m12;
        out[7]  = m13;
        out[8]  = m20;
        out[9]  = m21;
        out[10] = m22;
        out[11] = m23;
        out[12] = m30;
        out[13] = m31;
        out[14] = m32;
        out[15] = m33;

        return out;
    }

    static transpose(out, a) {
        if(out === a) {
            const a01 = a[1];
            const a02 = a[2];
            const a03 = a[3];
            const a12 = a[6];
            const a13 = a[7];
            const a23 = a[11];

            out[1]  = a[4];
            out[2]  = a[8];
            out[3]  = a[12];
            out[4]  = a01;
            out[6]  = a[9];
            out[7]  = a[13];
            out[8]  = a02;
            out[9]  = a12;
            out[11] = a[14];
            out[12] = a03;
            out[13] = a13;
            out[14] = a23;
        } else {
            out[0]  = a[0];
            out[1]  = a[4];
            out[2]  = a[8];
            out[3]  = a[12];
            out[4]  = a[1];
            out[5]  = a[5];
            out[6]  = a[9];
            out[7]  = a[13];
            out[8]  = a[2];
            out[9]  = a[6];
            out[10] = a[10];
            out[11] = a[14];
            out[12] = a[3];
            out[13] = a[7];
            out[14] = a[11];
            out[15] = a[15];
        }

        return out;
    }

    static invert(out, a) {
        const a00 = a[0];  const a01 = a[1];  const a02 = a[2];  const a03 = a[3];
        const a10 = a[4];  const a11 = a[5];  const a12 = a[6];  const a13 = a[7];
        const a20 = a[8];  const a21 = a[9];  const a22 = a[10]; const a23 = a[11];
        const a30 = a[12]; const a31 = a[13]; const a32 = a[14]; const a33 = a[15];

        const b00 = a00 * a11 - a01 * a10;
        const b01 = a00 * a12 - a02 * a10;
        const b02 = a00 * a13 - a03 * a10;
        const b03 = a01 * a12 - a02 * a11;
        const b04 = a01 * a13 - a03 * a11;
        const b05 = a02 * a13 - a03 * a12;
        const b06 = a20 * a31 - a21 * a30;
        const b07 = a20 * a32 - a22 * a30;
        const b08 = a20 * a33 - a23 * a30;
        const b09 = a21 * a32 - a22 * a31;
        const b10 = a21 * a33 - a23 * a31;
        const b11 = a22 * a33 - a23 * a32;

        const det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
        if(!det) return null;
        det = 1.0/det;

        out[0]  = (a11 * b11 - a12 * b10 + a13 * b09) * det;
        out[1]  = (a02 * b10 - a01 * b11 - a03 * b09) * det;
        out[2]  = (a31 * b05 - a32 * b04 + a33 * b03) * det;
        out[3]  = (a22 * b04 - a21 * b05 - a23 * b03) * det;
        out[4]  = (a12 * b08 - a10 * b11 - a13 * b07) * det;
        out[5]  = (a00 * b11 - a02 * b08 + a03 * b07) * det;
        out[6]  = (a32 * b02 - a30 * b05 - a33 * b01) * det;
        out[7]  = (a20 * b05 - a22 * b02 + a23 * b01) * det;
        out[8]  = (a10 * b10 - a11 * b08 + a13 * b06) * det;
        out[9]  = (a01 * b08 - a00 * b10 - a03 * b06) * det;
        out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
        out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
        out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
        out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
        out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
        out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;

        return out;
    }

    static adjoint(out, a) {
        const a00 = a[0];  const a01 = a[1];  const a02 = a[2];  const a03 = a[3];
        const a10 = a[4];  const a11 = a[5];  const a12 = a[6];  const a13 = a[7];
        const a20 = a[8];  const a21 = a[9];  const a22 = a[10]; const a23 = a[11];
        const a30 = a[12]; const a31 = a[13]; const a32 = a[14]; const a33 = a[15];

        const b00 = a00 * a11 - a01 * a10;
        const b01 = a00 * a12 - a02 * a10;
        const b02 = a00 * a13 - a03 * a10;
        const b03 = a01 * a12 - a02 * a11;
        const b04 = a01 * a13 - a03 * a11;
        const b05 = a02 * a13 - a03 * a12;
        const b06 = a20 * a31 - a21 * a30;
        const b07 = a20 * a32 - a22 * a30;
        const b08 = a20 * a33 - a23 * a30;
        const b09 = a21 * a32 - a22 * a31;
        const b10 = a21 * a33 - a23 * a31;
        const b11 = a22 * a33 - a23 * a32;

        out[0]  = a11 * b11 - a12 * b10 + a13 * b09;
        out[1]  = a02 * b10 - a01 * b11 - a03 * b09;
        out[2]  = a31 * b05 - a32 * b04 + a33 * b03;
        out[3]  = a22 * b04 - a21 * b05 - a23 * b03;
        out[4]  = a12 * b08 - a10 * b11 - a13 * b07;
        out[5]  = a00 * b11 - a02 * b08 + a03 * b07;
        out[6]  = a32 * b02 - a30 * b05 - a33 * b01;
        out[7]  = a20 * b05 - a22 * b02 + a23 * b01;
        out[8]  = a10 * b10 - a11 * b08 + a13 * b06;
        out[9]  = a01 * b08 - a00 * b10 - a03 * b06;
        out[10] = a30 * b04 - a31 * b02 + a33 * b00;
        out[11] = a21 * b02 - a20 * b04 - a23 * b00;
        out[12] = a11 * b07 - a10 * b09 - a12 * b06;
        out[13] = a00 * b09 - a01 * b07 + a02 * b06;
        out[14] = a31 * b01 - a30 * b03 - a32 * b00;
        out[15] = a20 * b03 - a21 * b01 + a22 * b00;

        return out;
    }

    static determinant(a) { 
        const a00 = a[0];  const a01 = a[1];  const a02 = a[2];  const a03 = a[3];
        const a10 = a[4];  const a11 = a[5];  const a12 = a[6];  const a13 = a[7];
        const a20 = a[8];  const a21 = a[9];  const a22 = a[10]; const a23 = a[11];
        const a30 = a[12]; const a31 = a[13]; const a32 = a[14]; const a33 = a[15];

        let b0 = a00 * a11 - a01 * a10;
        let b1 = a00 * a12 - a02 * a10;
        let b2 = a01 * a12 - a02 * a11;
        let b3 = a20 * a31 - a21 * a30;
        let b4 = a20 * a32 - a22 * a30;
        let b5 = a21 * a32 - a22 * a31;
        let b6 = a00 * b5 - a01 * b4 + a02 * b3;
        let b7 = a10 * b5 - a11 * b4 + a12 * b3;
        let b8 = a20 * b2 - a21 * b1 + a22 * b0;
        let b9 = a30 * b2 - a31 * b1 + a32 * b0;

        return a13 * b6 - a03 * b7 + a33 * b8 - a23 * b9;
     }

    static multiply(out, a, b) {
        const a00 = a[0];  const a01 = a[1];  const a02 = a[2];  const a03 = a[3];
        const a10 = a[4];  const a11 = a[5];  const a12 = a[6];  const a13 = a[7];
        const a20 = a[8];  const a21 = a[9];  const a22 = a[10]; const a23 = a[11];
        const a30 = a[12]; const a31 = a[13]; const a32 = a[14]; const a33 = a[15];

        const b0 = b[0];
        const b1 = b[1];
        const b2 = b[2];
        const b3 = b[3];
        out[0] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
        out[1] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
        out[2] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
        out[3] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

        b0 = b[4];
        b1 = b[5];
        b2 = b[6];
        b3 = b[7];
        out[4] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
        out[5] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
        out[6] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
        out[7] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

        b0 = b[8];
        b1 = b[9];
        b2 = b[10];
        b3 = b[11];
        out[8]  = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
        out[9]  = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
        out[10] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
        out[11] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

        b0 = b[12];
        b1 = b[13];
        b2 = b[14];
        b3 = b[15];
        out[12] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
        out[13] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
        out[14] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
        out[15] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

        return out;
    }
    static mul = mat4.multiply; // alias

    static translate(out, a, v) {
        const x = v.x; const y = v.y; const z = v.z;
        
        let a00, a01, a02, a03;
        let a10, a11, a12, a13;
        let a20, a21, a22, a23;

        if (a === out) {
            out[12] = a[0] * x + a[4] * y + a[8] * z + a[12];
            out[13] = a[1] * x + a[5] * y + a[9] * z + a[13];
            out[14] = a[2] * x + a[6] * y + a[10] * z + a[14];
            out[15] = a[3] * x + a[7] * y + a[11] * z + a[15];
        } else {
            a00 = a[0];
            a01 = a[1];
            a02 = a[2];
            a03 = a[3];
            a10 = a[4];
            a11 = a[5];
            a12 = a[6];
            a13 = a[7];
            a20 = a[8];
            a21 = a[9];
            a22 = a[10];
            a23 = a[11];
        
            out[0]  = a00;
            out[1]  = a01;
            out[2]  = a02;
            out[3]  = a03;
            out[4]  = a10;
            out[5]  = a11;
            out[6]  = a12;
            out[7]  = a13;
            out[8]  = a20;
            out[9]  = a21;
            out[10] = a22;
            out[11] = a23;
        
            out[12] = a00 * x + a10 * y + a20 * z + a[12];
            out[13] = a01 * x + a11 * y + a21 * z + a[13];
            out[14] = a02 * x + a12 * y + a22 * z + a[14];
            out[15] = a03 * x + a13 * y + a23 * z + a[15];
        }

        return out
    }
    static fromTranslation(out, v) {
        out[0]  = 1;
        out[1]  = 0;
        out[2]  = 0;
        out[3]  = 0;
        out[4]  = 0;
        out[5]  = 1;
        out[6]  = 0;
        out[7]  = 0;
        out[8]  = 0;
        out[9]  = 0;
        out[10] = 1;
        out[11] = 0;
        out[12] = v.x;
        out[13] = v.y;
        out[14] = v.z;
        out[15] = 1;

        return out;
    }

    static add(out, a, b) {
        out[0]  = a[0]  + b[0];
        out[1]  = a[1]  + b[1];
        out[2]  = a[2]  + b[2];
        out[3]  = a[3]  + b[3];
        out[4]  = a[4]  + b[4];
        out[5]  = a[5]  + b[5];
        out[6]  = a[6]  + b[6];
        out[7]  = a[7]  + b[7];
        out[8]  = a[8]  + b[8];
        out[9]  = a[9]  + b[9];
        out[10] = a[10] + b[10];
        out[11] = a[11] + b[11];
        out[12] = a[12] + b[12];
        out[13] = a[13] + b[13];
        out[14] = a[14] + b[14];
        out[15] = a[15] + b[15];

        return out;
    }

    static subtract(out, a, b) {
        out[0]  = a[0]  - b[0];
        out[1]  = a[1]  - b[1];
        out[2]  = a[2]  - b[2];
        out[3]  = a[3]  - b[3];
        out[4]  = a[4]  - b[4];
        out[5]  = a[5]  - b[5];
        out[6]  = a[6]  - b[6];
        out[7]  = a[7]  - b[7];
        out[8]  = a[8]  - b[8];
        out[9]  = a[9]  - b[9];
        out[10] = a[10] - b[10];
        out[11] = a[11] - b[11];
        out[12] = a[12] - b[12];
        out[13] = a[13] - b[13];
        out[14] = a[14] - b[14];
        out[15] = a[15] - b[15];

        return out;
    }
    static sub = mat4.subtract; // alias

    static multiplyScalar(out, a, b) {
        out[0]  = a[0]  * b[0];
        out[1]  = a[1]  * b[1];
        out[2]  = a[2]  * b[2];
        out[3]  = a[3]  * b[3];
        out[4]  = a[4]  * b[4];
        out[5]  = a[5]  * b[5];
        out[6]  = a[6]  * b[6];
        out[7]  = a[7]  * b[7];
        out[8]  = a[8]  * b[8];
        out[9]  = a[9]  * b[9];
        out[10] = a[10] * b[10];
        out[11] = a[11] * b[11];
        out[12] = a[12] * b[12];
        out[13] = a[13] * b[13];
        out[14] = a[14] * b[14];
        out[15] = a[15] * b[15];

        return out;
    }

    static multiplyScalarAndAdd(out, a, b, scale) {
        out[0]  = a[0]  + b[0]  * scale;
        out[1]  = a[1]  + b[1]  * scale;
        out[2]  = a[2]  + b[2]  * scale;
        out[3]  = a[3]  + b[3]  * scale;
        out[4]  = a[4]  + b[4]  * scale;
        out[5]  = a[5]  + b[5]  * scale;
        out[6]  = a[6]  + b[6]  * scale;
        out[7]  = a[7]  + b[7]  * scale;
        out[8]  = a[8]  + b[8]  * scale;
        out[9]  = a[9]  + b[9]  * scale;
        out[10] = a[10] + b[10] * scale;
        out[11] = a[11] + b[11] * scale;
        out[12] = a[12] + b[12] * scale;
        out[13] = a[13] + b[13] * scale;
        out[14] = a[14] + b[14] * scale;
        out[15] = a[15] + b[15] * scale;
        
        return out;
    }

    static rotate(out, a, rad, axis) {
        let x = axis.x; let y = axis.y; let z = axis.z;
        let len = Math.sqrt(x * x + y * y + z * z);
        if (len < mat.EPSILON) return null;
        
        len = 1 / len;
        x *= len; y *= len; z *= len;

        const sin = Math.sin(rad);
        const cos = Math.cos(rad);
        const tan = 1 - cos;
        
        const a00 = a[0]; const a01 = a[1]; const a02 = a[2];  const a03 = a[3];
        const a10 = a[4]; const a11 = a[5]; const a12 = a[6];  const a13 = a[7];
        const a20 = a[8]; const a21 = a[9]; const a22 = a[10]; const a23 = a[11];

        const b00 = x * x * tan + cos;     const b01 = y * x * tan + z * sin; const b02 = z * x * tan - y * sin;
        const b10 = x * y * tan - z * sin; const b11 = y * y * tan + cos;     const b12 = z * y * tan + x * sin;
        const b20 = x * z * tan + y * sin; const b21 = y * z * tan - x * sin; const b22 = z * z * tan + cos;

        out[0]  = a00 * b00 + a10 * b01 + a20 * b02;
        out[1]  = a01 * b00 + a11 * b01 + a21 * b02;
        out[2]  = a02 * b00 + a12 * b01 + a22 * b02;
        out[3]  = a03 * b00 + a13 * b01 + a23 * b02;
        out[4]  = a00 * b10 + a10 * b11 + a20 * b12;
        out[5]  = a01 * b10 + a11 * b11 + a21 * b12;
        out[6]  = a02 * b10 + a12 * b11 + a22 * b12;
        out[7]  = a03 * b10 + a13 * b11 + a23 * b12;
        out[8]  = a00 * b20 + a10 * b21 + a20 * b22;
        out[9]  = a01 * b20 + a11 * b21 + a21 * b22;
        out[10] = a02 * b20 + a12 * b21 + a22 * b22;
        out[11] = a03 * b20 + a13 * b21 + a23 * b22;
        
        if (a !== out) { // last row stays the same
            out[12] = a[12];
            out[13] = a[13];
            out[14] = a[14];
            out[15] = a[15];
        }

        return out;
    }
    static fromRotation(out, rad, axis) {
        const x = axis.x; const y = axis.y; const z = axis.z;
        const len = Math.sqrt(x * x + y * y + z * z);
        if (len < mat.EPSILON) return null;
        
        const sin = Math.sin(rad);
        const cos = Math.cos(rad);
        const tan = 1 - cos;

        len = 1 / len;
        x *= len; y *= len; z *= len;

        out[0]  = x * x * tan + cos;
        out[1]  = y * x * tan + z * sin;
        out[2]  = z * x * tan - y * sin;
        out[3]  = 0;
        out[4]  = x * y * tan - z * sin;
        out[5]  = y * y * tan + cos;
        out[6]  = z * y * tan + x * sin;
        out[7]  = 0;
        out[8]  = x * z * tan + y * sin;
        out[9]  = y * z * tan - x * sin;
        out[10] = z * z * tan + cos;
        out[11] = 0;
        out[12] = 0;
        out[13] = 0;
        out[14] = 0;
        out[15] = 1;

        return out;
    }
    static rotateX(out, a, rad) {
        const sin = Math.sin(rad);
        const cos = Math.cos(rad);

        const a10 = a[4];
        const a11 = a[5];
        const a12 = a[6];
        const a13 = a[7];
        const a20 = a[8];
        const a21 = a[9];
        const a22 = a[10];
        const a23 = a[11];

        if (a !== out) {
            out[0]  = a[0];
            out[1]  = a[1];
            out[2]  = a[2];
            out[3]  = a[3];
            out[12] = a[12];
            out[13] = a[13];
            out[14] = a[14];
            out[15] = a[15];
        }

        out[4]  = a10 * cos + a20 * sin;
        out[5]  = a11 * cos + a21 * sin;
        out[6]  = a12 * cos + a22 * sin;
        out[7]  = a13 * cos + a23 * sin;
        out[8]  = a20 * cos - a10 * sin;
        out[9]  = a21 * cos - a11 * sin;
        out[10] = a22 * cos - a12 * sin;
        out[11] = a23 * cos - a13 * sin;

        return out;
    }
    static fromXRotation(out, rad) {
        const sin = Math.sin(rad);
        const cos = Math.cos(rad);
      
        out[0]  = 1;
        out[1]  = 0;
        out[2]  = 0;
        out[3]  = 0;
        out[4]  = 0;
        out[5]  = cos;
        out[6]  = sin;
        out[7]  = 0;
        out[8]  = 0;
        out[9]  = -sin;
        out[10] = cos;
        out[11] = 0;
        out[12] = 0;
        out[13] = 0;
        out[14] = 0;
        out[15] = 1;

        return out;
    }
    static rotateY(out, a, rad) {
        const sin = Math.sin(rad);
        const cos = Math.cos(rad);

        const a00 = a[0];
        const a01 = a[1];
        const a02 = a[2];
        const a03 = a[3];
        const a20 = a[8];
        const a21 = a[9];
        const a22 = a[10];
        const a23 = a[11];

        if (a !== out) {
            out[4]  = a[4];
            out[5]  = a[5];
            out[6]  = a[6];
            out[7]  = a[7];
            out[12] = a[12];
            out[13] = a[13];
            out[14] = a[14];
            out[15] = a[15];
        }

        out[0]  = a00 * cos - a20 * sin;
        out[1]  = a01 * cos - a21 * sin;
        out[2]  = a02 * cos - a22 * sin;
        out[3]  = a03 * cos - a23 * sin;
        out[8]  = a00 * sin + a20 * cos;
        out[9]  = a01 * sin + a21 * cos;
        out[10] = a02 * sin + a22 * cos;
        out[11] = a03 * sin + a23 * cos;

        return out;
    }
    static fromYRotation(out, rad) {
        const sin = Math.sin(rad);
        const cos = Math.cos(rad);
      
        out[0]  = cos;
        out[1]  = 0;
        out[2]  = -sin;
        out[3]  = 0;
        out[4]  = 0;
        out[5]  = 1;
        out[6]  = 0;
        out[7]  = 0;
        out[8]  = sin;
        out[9]  = 0;
        out[10] = cos;
        out[11] = 0;
        out[12] = 0;
        out[13] = 0;
        out[14] = 0;
        out[15] = 1;

        return out;
    }
    static rotateZ(out, a, rad) {
        const sin = Math.sin(rad);
        const cos = Math.cos(rad);

        const a00 = a[0];
        const a01 = a[1];
        const a02 = a[2];
        const a03 = a[3];
        const a10 = a[4];
        const a11 = a[5];
        const a12 = a[6];
        const a13 = a[7];

        if (a !== out) {
            out[8]  = a[8];
            out[9]  = a[9];
            out[10] = a[10];
            out[11] = a[11];
            out[12] = a[12];
            out[13] = a[13];
            out[14] = a[14];
            out[15] = a[15];
        }

        out[0] = a00 * cos + a10 * sin;
        out[1] = a01 * cos + a11 * sin;
        out[2] = a02 * cos + a12 * sin;
        out[3] = a03 * cos + a13 * sin;
        out[4] = a10 * cos - a00 * sin;
        out[5] = a11 * cos - a01 * sin;
        out[6] = a12 * cos - a02 * sin;
        out[7] = a13 * cos - a03 * sin;

        return out;
    }
    static fromZRotation(out, rad) {
        const sin = Math.sin(rad);
        const cos = Math.cos(rad);
      
        out[0] = cos;
        out[1] = sin;
        out[2] = 0;
        out[3] = 0;
        out[4] = -sin;
        out[5] = cos;
        out[6] = 0;
        out[7] = 0;
        out[8] = 0;
        out[9] = 0;
        out[10] = 1;
        out[11] = 0;
        out[12] = 0;
        out[13] = 0;
        out[14] = 0;
        out[15] = 1;

        return out;
    }

    static frustum(out, left, right, bottom, top, near, far) {
        const rl = 1 / (right - left);
        const tb = 1 / (top - bottom);
        const nf = 1 / (near - far);

        out[0]  = near * 2 * rl;
        out[1]  = 0;
        out[2]  = 0;
        out[3]  = 0;
        out[4]  = 0;
        out[5]  = near * 2 * tb;
        out[6]  = 0;
        out[7]  = 0;
        out[8]  = (right + left) * rl;
        out[9]  = (top + bottom) * tb;
        out[10] = (far + near)   * nf;
        out[11] = -1;
        out[12] = 0;
        out[13] = 0;
        out[14] = far * near * 2 * nf;
        out[15] = 0;

        return out;
    }

    // near/far clip planes -> normalized device coordinate z range of [-1, 1]
    // null/und -> infinite proj matrix
    static perspectiveNO(out, fovY, aspect, near, far) {
        const f = 1.0 / Math.tan(fovY / 2);

        out[0] = f / aspect;
        out[1] = 0;
        out[2] = 0;
        out[3] = 0;
        out[4] = 0;
        out[5] = f;
        out[6] = 0;
        out[7] = 0;
        out[8] = 0;
        out[9] = 0;
        out[11] = -1;
        out[12] = 0;
        out[13] = 0;
        out[15] = 0;

        if (far != null && far !== Infinity) {
          const nf = 1 / (near - far);
          out[10] = (far + near) * nf;
          out[14] = 2 * far * near * nf;
        } else {
          out[10] = -1;
          out[14] = -2 * near;
        }

        return out;
    }
    static perspective = mat4.perspectiveNO

    static orthoNO(out, left, right, bottom, top, near, far) {
        const lr = 1 / (left - right);
        const bt = 1 / (bottom - top);
        const nf = 1 / (near - far);

        out[0]  = -2 * lr;
        out[1]  = 0;
        out[2]  = 0;
        out[3]  = 0;
        out[4]  = 0;
        out[5]  = -2 * bt;
        out[6]  = 0;
        out[7]  = 0;
        out[8]  = 0;
        out[9]  = 0;
        out[10] = 2 * nf;
        out[11] = 0;
        out[12] = (left + right) * lr;
        out[13] = (top + bottom) * bt;
        out[14] = (far + near) * nf;
        out[15] = 1;

        return out;
    }
    static ortho = mat4.orthoNO;

    static scale(out, a, v) {
        const x = v.x; const y = v.y; const z = v.z;
        
        out[0]   = a[0] * x;
        out[1]   = a[1] * x;
        out[2]   = a[2] * x;
        out[3]   = a[3] * x;

        out[4]   = a[4] * y;
        out[5]   = a[5] * y;
        out[6]   = a[6] * y;
        out[7]   = a[7] * y;

        out[8]   = a[8] * z;
        out[9]   = a[9] * z;
        out[10] = a[10] * z;
        out[11] = a[11] * z;

        out[12] = a[12];
        out[13] = a[13];
        out[14] = a[14];
        out[15] = a[15];

        return out;
    }
    static fromScaling(out, v) {
        out[0]  = v.x;
        out[1]  = 0;
        out[2]  = 0;
        out[3]  = 0;
        out[4]  = 0;
        out[5]  = v.y;
        out[6]  = 0;
        out[7]  = 0;
        out[8]  = 0;
        out[9]  = 0;
        out[10] = v.z;
        out[11] = 0;
        out[12] = 0;
        out[13] = 0;
        out[14] = 0;
        out[15] = 1;

        return out;
    }

    static frob(a) {
        return Math.sqrt(
          a[0]  * a[0]  + a[1]  * a[1]  +
          a[2]  * a[2]  + a[3]  * a[3]  +
          a[4]  * a[4]  + a[5]  * a[5]  +
          a[6]  * a[6]  + a[7]  * a[7]  +
          a[8]  * a[8]  + a[9]  * a[9]  +
          a[10] * a[10] + a[11] * a[11] +
          a[12] * a[12] + a[13] * a[13] +
          a[14] * a[14] + a[15] * a[15]
        );
    }

    static equals(a, b) {
        const a0 = a[0];   const a1 = a[1];   const a2 = a[2];   const a3 = a[3];
        const a4 = a[4];   const a5 = a[5];   const a6 = a[6];   const a7 = a[7];
        const a8 = a[8];   const a9 = a[9];   const a10 = a[10]; const a11 = a[11];
        const a12 = a[12]; const a13 = a[13]; const a14 = a[14]; const a15 = a[15];

        const b0 = b[0];   const b1 = b[1];   const b2 = b[2];   const b3 = b[3];
        const b4 = b[4];   const b5 = b[5];   const b6 = b[6];   const b7 = b[7];
        const b8 = b[8];   const b9 = b[9];   const b10 = b[10]; const b11 = b[11];
        const b12 = b[12]; const b13 = b[13]; const b14 = b[14]; const b15 = b[15];

        return (
            Math.abs(a0  - b0)  <= mat.EPSILON * Math.max(1.0, Math.abs(a0),  Math.abs(b0))  &&
            Math.abs(a1  - b1)  <= mat.EPSILON * Math.max(1.0, Math.abs(a1),  Math.abs(b1))  &&
            Math.abs(a2  - b2)  <= mat.EPSILON * Math.max(1.0, Math.abs(a2),  Math.abs(b2))  &&
            Math.abs(a3  - b3)  <= mat.EPSILON * Math.max(1.0, Math.abs(a3),  Math.abs(b3))  &&
            Math.abs(a4  - b4)  <= mat.EPSILON * Math.max(1.0, Math.abs(a4),  Math.abs(b4))  &&
            Math.abs(a5  - b5)  <= mat.EPSILON * Math.max(1.0, Math.abs(a5),  Math.abs(b5))  &&
            Math.abs(a6  - b6)  <= mat.EPSILON * Math.max(1.0, Math.abs(a6),  Math.abs(b6))  &&
            Math.abs(a7  - b7)  <= mat.EPSILON * Math.max(1.0, Math.abs(a7),  Math.abs(b7))  &&
            Math.abs(a8  - b8)  <= mat.EPSILON * Math.max(1.0, Math.abs(a8),  Math.abs(b8))  &&
            Math.abs(a9  - b9)  <= mat.EPSILON * Math.max(1.0, Math.abs(a9),  Math.abs(b9))  &&
            Math.abs(a10 - b10) <= mat.EPSILON * Math.max(1.0, Math.abs(a10), Math.abs(b10)) &&
            Math.abs(a11 - b11) <= mat.EPSILON * Math.max(1.0, Math.abs(a11), Math.abs(b11)) &&
            Math.abs(a12 - b12) <= mat.EPSILON * Math.max(1.0, Math.abs(a12), Math.abs(b12)) &&
            Math.abs(a13 - b13) <= mat.EPSILON * Math.max(1.0, Math.abs(a13), Math.abs(b13)) &&
            Math.abs(a14 - b14) <= mat.EPSILON * Math.max(1.0, Math.abs(a14), Math.abs(b14)) &&
            Math.abs(a15 - b15) <= mat.EPSILON * Math.max(1.0, Math.abs(a15), Math.abs(b15))
        );
    }
    static exactEquals(a, b) { 
        return (
            a[0]  === b[0]  && a[1]  === b[1]  &&
            a[2]  === b[2]  && a[3]  === b[3]  &&
            a[4]  === b[4]  && a[5]  === b[5]  &&
            a[6]  === b[6]  && a[7]  === b[7]  &&
            a[8]  === b[8]  && a[9]  === b[9]  &&
            a[10] === b[10] && a[11] === b[11] &&
            a[12] === b[12] && a[13] === b[13] &&
            a[14] === b[14] && a[15] === b[15]
        ); 
    }

    static toString(a) { return `mat2(${a[0]}, ${a[1]}, ${a[2]}, ${a[3]} ${a[4]},  ${a[5]},  ${a[6]},  ${a[7]},  ${a[8]},  ${a[9]},  ${a[10]},  ${a[11]},  ${a[12]},  ${a[13]},  ${a[14]} ${a[15]})` }
}