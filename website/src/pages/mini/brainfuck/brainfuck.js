/**
 * author thebadlorax
 * github: https://github.com/thebadlorax
 * copyright 2026
*/

/* brainfuck commands:
 * >    increment pointer
 * <    decrement pointer
 * +    increment byte at pointer
 * -    decrement byte at pointer
 * .    output byte at pointer
 * ,    get user input and set byte at pointer to it
 * [    jump forward to the instruction past the matching ] if the byte at the pointer is zero
 * ]    jump backward to the instruction past the matching [ unless the byte at the pointer is zero
*/
export class BrainfuckProgram {
    static MAXIMUM_CYCLES = 100000000;
    static BYTES_LENGTH = 30000;

    static formatProgramString = (str) => {
        str = str.replace(/[\r\n]+/g, ""); // remove newlines
        str = str.replaceAll(" ", "");
        str = str.split("");
        const final = new Array();
        str.forEach(c => { 
            if([">", "<", "+", "-", ".", ",", "[", "]"].includes(c)) final.push(c);
        })
        return final;
    }
    static findLoops(prog) {
        const stack = [];
        const loops = new Map();
    
        for(let i = 0; i < prog.length; i++) {
            if(prog[i] === "[") stack.push(i);
            else if(prog[i] === "]") {
                if(stack.length === 0) throw new Error("Unmatched closing bracket");
    
                const start = stack.pop();
                loops.set(start, i);
                loops.set(i, start);
            }
        }
    
        if(stack.length !== 0) throw new Error("Unmatched opening bracket");
        return loops;
    }

    constructor(prog) {
        this.bytes = new Uint8Array(BrainfuckProgram.BYTES_LENGTH).fill(0);
        this.prog = BrainfuckProgram.formatProgramString(prog);
        this.loops = BrainfuckProgram.findLoops(this.prog);
    }

    run() {
        let inst_pointer = 0, data_pointer = 0, cycles = 0;

        while(inst_pointer < this.prog.length) {
            switch(this.prog[inst_pointer]) {
                case ">": { data_pointer++; if(data_pointer > BrainfuckProgram.BYTES_LENGTH-1) data_pointer = 0; break; }
                case "<": { data_pointer--; if(data_pointer < 0) data_pointer = BrainfuckProgram.BYTES_LENGTH-1; break; }
                case "+": { this.bytes[data_pointer]++; break; }
                case "-": { this.bytes[data_pointer]--; break; }
                case ".": { console.log(this.bytes[data_pointer]); break; }
                case ",": {
                    const input = Number(prompt("it's asking you for a number from 0 to 255"));
                    if(input < 0 || input > 255) { console.error(`number given (${input}) is not proper uint8 :(`); break };
                    this.bytes[data_pointer] = input;
                    break;
                }
                case "[": {
                    if(this.bytes[data_pointer] === 0) inst_pointer = this.loops.get(inst_pointer);
                    break;
                }
                case "]": {
                    if(this.bytes[data_pointer] !== 0) inst_pointer = this.loops.get(inst_pointer);
                    break;
                }
            };
            inst_pointer++; cycles++;
            if(cycles > BrainfuckProgram.MAXIMUM_CYCLES) {
                console.warn("hit maximum cycle count"); break;
            };
        }
    }
}