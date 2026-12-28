/**
 * author thebadlorax
 * github: https://github.com/thebadlorax
 * copyright 2026
*/

export class vec {
    static two(x=null, y=null) { return new vec2(x, y) }
    static three(x=null, y=null, z=null) { return new vec3(x, y, z) }
    static four(x=null, y=null, z=null, w=null) { return new vec4(x, y, z, w) }
    static dot(v1, v2) {
        if(v1.constructor !== v2.constructor) throw new Error("cannot compute dot product of 2 different types of vectors");
        if(v1 instanceof vec2) return v1.x * v2.x + v1.y * v2.y;
        if(v1 instanceof vec3) return v1.x * v2.x + v1.y * v2.y + v1.z * v2.z;
        if(v1 instanceof vec4) return v1.x * v2.x + v1.y * v2.y + v1.z * v2.z + v1.w * v2.w;
    }
    constructor() { throw new Error("what the fuck are you doing") }
}
export const Vector = vec; // alias

export class vec2 {
    constructor(x=null, y=null) { this.x = x; this.y = y; }

    addIp(vector)  { this.x += vector.x; this.y += vector.y; return this; }
    add(vector)    { return new Vector2(this.x + vector.x, this.y + vector.y) }
    sAddIp(scalar) { this.x += scalar; this.y += scalar; return this; }
    sAdd(scalar)   { return new Vector2(this.x + scalar, this.y + scalar) }
    xyAddIp(x, y)  { this.x += x; this.y += y; return this; }
    xyAdd(x, y)    { return new Vector2(this.x + x, this.y + y) }

    subIp(vector)  { this.x -= vector.x; this.y -= vector.y; return this; }
    sub(vector)    { return new Vector2(this.x - vector.x, this.y - vector.y) }
    sSubIp(scalar) { this.x -= scalar; this.y -= scalar; return this; }
    sSub(scalar)   { return new Vector2(this.x - scalar, this.y - scalar) }
    xySubIp(x, y)  { this.x -= x; this.y -= y; return this; }
    xySub(x, y)    { return new Vector2(this.x - x, this.y - y) }

    divIp(vector)  { this.x /= vector.x; this.y /= vector.y; return this; }
    div(vector)    { return new Vector2(this.x / vector.x, this.y / vector.y) }
    sDivIp(scalar) { this.x /= scalar; this.y /= scalar; return this; }
    sDiv(scalar)   { return new Vector2(this.x / scalar, this.y / scalar) }
    xyDivIp(x, y)  { this.x /= x; this.y /= y; return this; }
    xyDiv(x, y)    { return new Vector2(this.x / x, this.y / y) }

    mulIp(vector)  { this.x *= vector.x; this.y *= vector.y; return this; }
    mul(vector)    { return new Vector2(this.x * vector.x, this.y * vector.y) }
    sMulIp(scalar) { this.x *= scalar; this.y *= scalar; return this; }
    sMul(scalar)   { return new Vector2(this.x * scalar, this.y * scalar) }
    xyMulIp(x, y)  { this.x *= x; this.y *= y; return this; }
    xyMul(x, y)    { return new Vector2(this.x * x, this.y * y) }

    setIp(vector)  { this.x = vector.x; this.y = vector.y; return this; }
    set(vector)    { return new Vector2(vector.x, vector.y) }
    xySetIp(x, y)  { this.x = x; this.y = y; return this; }

    normalizeIp()  { this.sDivIp(Math.sqrt(Math.pow(this.x, 2) + Math.pow(this.y, 2))); return this; }
    normalize()    { return new Vector2(this.x, this.y).sDiv(Math.sqrt(Math.pow(this.x, 2) + Math.pow(this.y, 2))) }

    invertIp()     { this.x *= -1; this.y *= -1; return this; }
    invert()       { return new Vector2(this.x * -1, this.y * -1) }

    floorIp()      { this.x = Math.floor(this.x); this.y = Math.floor(this.y); return this; }
    floor()        { return new Vector2(Math.floor(this.x), Math.floor(this.y)) }

    isZero()       { return (this.x < 0.0001 && this.y < 0.0001) }
    isNull()       { return (this.x == null || this.y == null) }

    copy()         { return new Vector2(this.x, this.y); }

    sum()          { return this.x + this.y }

    dist(vector)   { return Math.sqrt(Math.pow(vector.x-this.x,2) + Math.pow(vector.y-this.y,2)) }

    toString()     { return `Vector2(${this.x}, ${this.y})` }
}
export const Vector2 = vec2;

export class vec3 {
    constructor(x=null, y=null, z=null) { this.x = x; this.y = y; this.z = z; }

    addIp(vector)      { this.x += vector.x; this.y += vector.y; this.z += vector.z; return this; }
    add(vector)        { return new Vector3(this.x + vector.x, this.y + vector.y, this.z + vector.z) }
    sAddIp(scalar)     { this.x += scalar; this.y += scalar;  this.z += scalar; return this; }
    sAdd(scalar)       { return new Vector3(this.x + scalar, this.y + scalar, this.z + scalar) }
    xyzAddIp(x, y, z)  { this.x += x; this.y += y; this.z += z; return this; }
    xyzAdd(x, y, z)    { return new Vector3(this.x + x, this.y + y, this.z + z) }

    subIp(vector)      { this.x -= vector.x; this.y -= vector.y; this.z -= vector.z; return this; }
    sub(vector)        { return new Vector3(this.x - vector.x, this.y - vector.y, this.z - vector.z) }
    sSubIp(scalar)     { this.x -= scalar; this.y -= scalar; this.z -= scalar; return this; }
    sSub(scalar)       { return new Vector3(this.x - scalar, this.y - scalar, this.z - scalar) }
    xyzSubIp(x, y, z)  { this.x -= x; this.y -= y; this.z -= z; return this; }
    xyzSub(x, y, z)    { return new Vector3(this.x - x, this.y - y, this.z - z) }

    divIp(vector)      { this.x /= vector.x; this.y /= vector.y; this.z /= vector.z; return this; }
    div(vector)        { return new Vector3(this.x / vector.x, this.y / vector.y, this.z / vector.z) }
    sDivIp(scalar)     { this.x /= scalar; this.y /= scalar; this.z /= scalar; return this; }
    sDiv(scalar)       { return new Vector3(this.x / scalar, this.y / scalar, this.z / scalar) }
    xyzDivIp(x, y, z)  { this.x /= x; this.y /= y; this.z /= z; return this; }
    xyzDiv(x, y, z)    { return new Vector3(this.x / x, this.y / y, this.z / z) }

    mulIp(vector)      { this.x *= vector.x; this.y *= vector.y; this.z *= vector.z; return this; }
    mul(vector)        { return new Vector3(this.x * vector.x, this.y * vector.y, this.z * vector.z) }
    sMulIp(scalar)     { this.x *= scalar; this.y *= scalar; this.z *= scalar; return this; }
    sMul(scalar)       { return new Vector3(this.x * scalar, this.y * scalar, this.z * scalar) }
    xyzMulIp(x, y, z)  { this.x *= x; this.y *= y; this.z *= z; return this; }
    xyzMul(x, y, z)    { return new Vector3(this.x * x, this.y * y, this.z * z) }

    setIp(vector)      { this.x = vector.x; this.y = vector.y; this.z = vector.z; return this; }
    set(vector)        { return new Vector3(vector.x, vector.y, vector.z) }
    xyzSetIp(x, y, z)  { this.x = x; this.y = y; this.z = z; return this; }

    normalizeIp()      { this.sDivIp(Math.sqrt(Math.pow(this.x, 2) + Math.pow(this.y, 2) + Math.pow(this.z, 2))); return this; }
    normalize()        { return new Vector3(this.x, this.y, this.z).sDiv(Math.sqrt(Math.pow(this.x, 2) + Math.pow(this.y, 2) + Math.pow(this.z, 2))) }

    invertIp()         { this.x *= -1; this.y *= -1; this.z *= -1; return this; }
    invert()           { return new Vector3(this.x * -1, this.y * -1, this.z * -1) }

    floorIp()          { this.x = Math.floor(this.x); this.y = Math.floor(this.y); this.z = Math.floor(this.z); return this; }
    floor()            { return new Vector3(Math.floor(this.x), Math.floor(this.y), Math.floor(this.z)) }

    isZero()           { return (this.x < 0.0001 && this.y < 0.0001 && this.z < 0.0001) }
    isNull()           { return (this.x == null || this.y == null || this.z == null) }

    copy()             { return new Vector3(this.x, this.y, this.z); }

    sum()              { return this.x + this.y + this.z }

    dist(vector)       { return Math.sqrt(Math.pow(vector.x-this.x,2) + Math.pow(vector.y-this.y,2) + Math.pow(vector.z-this.z,2)) }

    toString()         { return `Vector3(${this.x}, ${this.y}, ${this.z})` }
}
export const Vector3 = vec3;

export class vec4 {
    constructor(x=null, y=null, z=null, w=null) { this.x = x; this.y = y; this.z = z; this.w = w; }

    addIp(vector)          { this.x += vector.x; this.y += vector.y; this.z += vector.z; this.w += vector.w; return this; }
    add(vector)            { return new Vector4(this.x + vector.x, this.y + vector.y, this.z + vector.z, this.w += vector.w) }
    sAddIp(scalar)         { this.x += scalar; this.y += scalar;  this.z += scalar; this.w += scalar; return this; }
    sAdd(scalar)           { return new Vector4(this.x + scalar, this.y + scalar, this.z + scalar, this.w + scalar) }
    xyzwAddIp(x, y, z, w)  { this.x += x; this.y += y; this.z += z; this.w += w; return this; }
    xyzwAdd(x, y, z, w)    { return new Vector4(this.x + x, this.y + y, this.z + z, this.w + w) }

    subIp(vector)          { this.x -= vector.x; this.y -= vector.y; this.z -= vector.z; this.w -= vector.w; return this; }
    sub(vector)            { return new Vector4(this.x - vector.x, this.y - vector.y, this.z - vector.z, this.w - vector.w) }
    sSubIp(scalar)         { this.x -= scalar; this.y -= scalar; this.z -= scalar; this.w -= scalar; return this; }
    sSub(scalar)           { return new Vector4(this.x - scalar, this.y - scalar, this.z - scalar, this.w - scalar) }
    xyzwSubIp(x, y, z, w)  { this.x -= x; this.y -= y; this.z -= z; this.w -= w; return this; }
    xyzwSub(x, y, z, w)    { return new Vector4(this.x - x, this.y - y, this.z - z, this.w - w) }

    divIp(vector)          { this.x /= vector.x; this.y /= vector.y; this.z /= vector.z; this.w /= vector.w; return this; }
    div(vector)            { return new Vector4(this.x / vector.x, this.y / vector.y, this.z / vector.z, this.w / vector.w) }
    sDivIp(scalar)         { this.x /= scalar; this.y /= scalar; this.z /= scalar; this.w /= scalar; return this; }
    sDiv(scalar)           { return new Vector4(this.x / scalar, this.y / scalar, this.z / scalar, this.w / scalar) }
    xyzwDivIp(x, y, z, w)  { this.x /= x; this.y /= y; this.z /= z; this.w /= w; return this; }
    xyzwDiv(x, y, z, w)    { return new Vector4(this.x / x, this.y / y, this.z / z, this.w / w) }

    mulIp(vector)          { this.x *= vector.x; this.y *= vector.y; this.z *= vector.z; this.w *= vector.w; return this; }
    mul(vector)            { return new Vector4(this.x * vector.x, this.y * vector.y, this.z * vector.z, this.w * vector.w) }
    sMulIp(scalar)         { this.x *= scalar; this.y *= scalar; this.z *= scalar; this.w *= scalar; return this; }
    sMul(scalar)           { return new Vector4(this.x * scalar, this.y * scalar, this.z * scalar, this.w * scalar) }
    xyzwMulIp(x, y, z, w)  { this.x *= x; this.y *= y; this.z *= z; this.w *= w; return this; }
    xyzwMul(x, y, z, w)    { return new Vector4(this.x * x, this.y * y, this.z * z, this.w * w) }

    setIp(vector)          { this.x = vector.x; this.y = vector.y; this.z = vector.z; this.w = vector.w; return this; }
    set(vector)            { return new Vector4(vector.x, vector.y, vector.z, vector.w) }
    xyzwSetIp(x, y, z, w)  { this.x = x; this.y = y; this.z = z; this.w = w; return this; }

    normalizeIp()          { this.sDivIp(Math.sqrt(Math.pow(this.x, 2) + Math.pow(this.y, 2) + Math.pow(this.z, 2) + Math.pow(this.w, 2))); return this; }
    normalize()            { return new Vector4(this.x, this.y, this.z).sDiv(Math.sqrt(Math.pow(this.x, 2) + Math.pow(this.y, 2) + Math.pow(this.z, 2) + Math.pow(this.w, 2))) }

    invertIp()             { this.x *= -1; this.y *= -1; this.z *= -1;  this.w *= -1; return this; }
    invert()               { return new Vector4(this.x * -1, this.y * -1, this.z * -1, this.w * -1) }

    floorIp()              { this.x = Math.floor(this.x); this.y = Math.floor(this.y); this.z = Math.floor(this.z); this.w = Math.floor(this.w); return this; }
    floor()                { return new Vector4(Math.floor(this.x), Math.floor(this.y), Math.floor(this.z), Math.floor(this.w)) }

    isZero()               { return (this.x < 0.0001 && this.y < 0.0001 && this.z < 0.0001 && this.w < 0.0001) }
    isNull()               { return (this.x == null || this.y == null || this.z == null || this.w == null) }

    copy()                 { return new Vector4(this.x, this.y, this.z, this.w); }

    sum()                  { return this.x + this.y + this.z + this.w }

    dist(vector)           { return Math.sqrt(Math.pow(vector.x-this.x,2) + Math.pow(vector.y-this.y,2) + Math.pow(vector.z-this.z,2) + Math.pow(vector.w-this.w,2)) }

    toString()             { return `Vector4(${this.x}, ${this.y}, ${this.z}, ${this.w})` }
}
export const Vector4 = vec4;