const t = new Array(999);
t.fill(false);
for(let x = 0; x <= t.length; x++) {
    if(x % 3 != 0) continue;
    for(let y = 0; y < t.length; y++) {
        t[y] = y % x == 0 ? !t[y] : t[y]
    }
}
t[0] = false;

let a = [];
t.forEach((t, i) => {
    if(t) a.push(i)
})

console.log(a)