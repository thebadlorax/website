/**
 * author thebadlorax
 * github: https://github.com/thebadlorax
 * copyright 2026
*/

/* old anagram method
const clean = (str) => str.toLowerCase().split('').sort().join(''); // sorts strings by character, this is usually used to detect anagrams but it works to turn stubborn numbers and their digits into the same number
// example: 2160 -> 0126 | 1260 -> 0126
const isAnagramTypeStubbornNumber = (a, b) => {
    const res = String(a*b);
    const ab = String(a).concat(String(b));
    return clean(ab) == clean(res); // if the multiplied result is an anagram of the inputs, it's a stubborn number
}
*/

const reverse = (str) => { return str.split("").reverse().join("") }
const isSequentialTypeStubbornNumber = (a, b) => {
    const i1 = String(a); const i2 = String(b);
    const r1 = reverse(String(a)); const r2 = reverse(String(b));
    const res = String(a*b);

    // terrible way to do this but it works (example: [35, 41])
    // the better way is probably array permutations
    const combinations = [
        `${i1}${i2}`, // 3541
        `${i2}${i1}`, // 4135
        `${r1}${i2}`, // 5341
        `${i1}${r2}`, // 3514
        `${r2}${i1}`, // 1435 <- correct
        `${i2}${r1}`, // 4153
        `${r1}${r2}`, // 1435
        `${r2}${r1}`, // 3514
    ]

    return combinations.map(c => c == res).includes(true);
}

const getMultiples = (number) => {
    let found = [];
    for(let x = 0; x <= number; x++) { if(number % x == 0) found.push(x) }
    return found;
}

const findStubbornNumbersForDigit = async (digits, one_digits=false, fast=false) => {
    return new Promise((resolve, reject) => {
        const max = Number(String(9).repeat(digits));
        const min = one_digits ? 0 : Number(`1${String(0).repeat(digits-1)}`);

        const found = new Array();
        for(let x = min; x < max; x++) {
            for(let y = min; y < max; y++) {
                if(found.length > 0 && fast) resolve(found.sort((a, b) => a.product - b.product));
                const stubborn = isSequentialTypeStubbornNumber(x, y);
                if(!stubborn) continue;
        
                if(found.map(f => f.inputs).filter(f => (f[0] == x || f[0] == y) && f[1] == x || f[1] == y).length > 0) continue; // filter duplicates
                found.push({
                    inputs: [x, y],
                    product: x*y,
                    other: {
                        sum: x+y,
                        difference: Math.abs(x-y),
                        quotient: x/y,
                        multiples: [getMultiples(x), getMultiples(y)]
                    }
                });
            }
        }

        const d = found.sort((a, b) => a.product - b.product);
        new_data = d;
        resolve(d);
    })
}

let new_data = null;
const ele = document.getElementById("found");
setInterval(() => {
    if(new_data == null) return;
    const found = new_data;
    ele.innerHTML = `number found: ${found.length}<br><br>${found.map((f, i) => `${f.inputs[0]} * ${f.inputs[1]} = ${f.product}${i != found.length-1 ? "," : ""}<br>`).join("")}`;
    new_data = null;
})

let warned = false;
document.getElementById("digits").addEventListener("change", async () => {
    if(warned) return;
    if(document.getElementById("digits").value > 3) {
        alert("anything higher than 3 can take forever or crash your browser");
        warned = true;
    }
})
document.getElementById("calc").addEventListener("click", async () => {
    return new Promise(async (resolve, reject) => {
        const digits = document.getElementById("digits").value;
        if(!digits == null || digits <= 0) {
            alert("must be greater than 0");
            resolve();
        }
        const p = document.getElementById("found");
        p.innerHTML = `WORKING`
    
        console.log("a")
    
        const do_one_digits = document.getElementById("one-digits").checked;
        const do_fast = document.getElementById("fast").checked;
    
        findStubbornNumbersForDigit(digits, do_one_digits, do_fast);
        resolve()
    })
});

//console.log();