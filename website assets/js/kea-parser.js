(() => {
  "use strict";

  class KeaParseError extends Error {
    constructor(message, position) {
      super(message);
      this.name = "KeaParseError";
      this.position = position;
    }
  }

  function isDigit(character) {
    return character >= "0" && character <= "9";
  }

  function isIdentifierStart(character) {
    return (character >= "A" && character <= "Z")
      || (character >= "a" && character <= "z")
      || character === "_";
  }

  function isIdentifierPart(character) {
    return isIdentifierStart(character) || isDigit(character);
  }

  function tokenize(source) {
    const characters = Array.from(source);
    const tokens = [];
    let index = 0;

    while (index < characters.length) {
      const character = characters[index];
      if (/\s/u.test(character)) {
        index += 1;
        continue;
      }
      if (character === "/" && characters[index + 1] === "/") {
        index += 2;
        while (index < characters.length && characters[index] !== "\n") {
          index += 1;
        }
        continue;
      }
      if ("{}[]():,;".includes(character)) {
        tokens.push({ kind: character, value: character, position: index });
        index += 1;
        continue;
      }
      if (character === '"') {
        const start = index;
        const value = [];
        index += 1;
        let closed = false;
        while (index < characters.length) {
          const current = characters[index];
          index += 1;
          if (current === "\\") {
            if (index >= characters.length) {
              break;
            }
            const escaped = characters[index];
            index += 1;
            const escapes = { n: "\n", r: "\r", t: "\t", '"': '"', "\\": "\\" };
            value.push(Object.hasOwn(escapes, escaped) ? escapes[escaped] : escaped);
          } else if (current === '"') {
            closed = true;
            break;
          } else {
            value.push(current);
          }
        }
        if (!closed) {
          throw new KeaParseError("Unterminated string", start);
        }
        tokens.push({ kind: "string", value: value.join(""), position: start });
        continue;
      }

      let numberEnd = index;
      if (characters[numberEnd] === "-") {
        numberEnd += 1;
      }
      const integerStart = numberEnd;
      if (characters[numberEnd] === "0") {
        numberEnd += 1;
      } else {
        while (isDigit(characters[numberEnd])) {
          numberEnd += 1;
        }
      }
      if (numberEnd > integerStart) {
        if (characters[numberEnd] === ".") {
          let fractionEnd = numberEnd + 1;
          while (isDigit(characters[fractionEnd])) {
            fractionEnd += 1;
          }
          if (fractionEnd > numberEnd + 1) {
            numberEnd = fractionEnd;
          }
        }
        const raw = characters.slice(index, numberEnd).join("");
        const value = Number(raw);
        if (!Number.isFinite(value) || (Number.isInteger(value) && !Number.isSafeInteger(value))) {
          throw new KeaParseError("Number is outside JavaScript's safe numeric range", index);
        }
        tokens.push({ kind: "number", value, position: index });
        index = numberEnd;
        continue;
      }

      if (isIdentifierStart(character)) {
        const start = index;
        index += 1;
        while (isIdentifierPart(characters[index])) {
          index += 1;
        }
        const value = characters.slice(start, index).join("");
        if (value !== "_UPDATE_") {
          tokens.push({ kind: "identifier", value, position: start });
        }
        continue;
      }
      throw new KeaParseError(`Unexpected character ${JSON.stringify(character)}`, index);
    }

    tokens.push({ kind: "eof", value: null, position: characters.length });
    return tokens;
  }

  class Parser {
    constructor(source) {
      this.tokens = tokenize(source);
      this.index = 0;
    }

    get current() {
      return this.tokens[this.index];
    }

    advance() {
      const token = this.current;
      this.index += 1;
      return token;
    }

    error(message) {
      return new KeaParseError(message, this.current.position);
    }

    expect(kind) {
      if (this.current.kind !== kind) {
        throw this.error(`Expected ${JSON.stringify(kind)}, got ${JSON.stringify(this.current.kind)}`);
      }
      return this.advance();
    }

    parse() {
      this.expect("[");
      const header = this.expect("identifier");
      if (header.value !== "keafile") {
        throw this.error("Document must begin with [keafile]");
      }
      this.expect("]");
      const startMarker = this.expect("identifier");
      if (startMarker.value !== "_ENTRY_" && startMarker.value !== "_START_") {
        throw this.error("Expected _ENTRY_ or _START_");
      }

      const values = Object.create(null);
      while (this.current.kind !== "eof") {
        if (this.current.kind === "identifier" && ["_END_", "_OUTPUT_"].includes(this.current.value)) {
          this.advance();
          if (this.current.kind !== "eof") {
            throw this.error("Unexpected content after document end marker");
          }
          return values;
        }
        const key = this.parseKey();
        this.expect(":");
        values[key] = this.parseValue();
        this.consumeSeparator();
      }
      throw this.error("Missing _END_ or _OUTPUT_");
    }

    parseKey() {
      if (this.current.kind === "string" || this.current.kind === "identifier") {
        return this.advance().value;
      }
      throw this.error("Expected a key");
    }

    parseValue() {
      const token = this.current;
      if (token.kind === "string" || token.kind === "number") {
        return this.advance().value;
      }
      if (token.kind === "identifier") {
        const value = this.advance().value;
        if (value === "true") {
          return true;
        }
        if (value === "false") {
          return false;
        }
        if (value === "null") {
          return null;
        }
        return this.current.kind === "(" ? this.parseFunction(value) : value;
      }
      if (token.kind === "[") {
        return this.parseArray();
      }
      if (token.kind === "{") {
        return this.parseObject();
      }
      throw this.error("Expected a value");
    }

    parseArray() {
      this.expect("[");
      const values = [];
      while (this.current.kind !== "]") {
        if (this.current.kind === "eof") {
          throw this.error("Unterminated array");
        }
        values.push(this.parseValue());
        this.consumeSeparator();
      }
      this.expect("]");
      return values;
    }

    parseObject() {
      this.expect("{");
      const values = Object.create(null);
      while (this.current.kind !== "}") {
        if (this.current.kind === "eof") {
          throw this.error("Unterminated object");
        }
        const key = this.parseKey();
        this.expect(":");
        values[key] = this.parseValue();
        this.consumeSeparator();
      }
      this.expect("}");
      return values;
    }

    parseFunction(name) {
      this.expect("(");
      const args = [];
      while (this.current.kind !== ")") {
        if (this.current.kind === "eof") {
          throw this.error("Unterminated function call");
        }
        args.push(this.parseValue());
        this.consumeSeparator();
      }
      this.expect(")");

      if (name === "random") {
        if (args.length === 0) {
          throw this.error("random() needs at least one argument");
        }
        return args[Math.floor(Math.random() * args.length)];
      }
      if (name === "rr") {
        if (args.length !== 2) {
          throw this.error("rr() needs exactly two arguments");
        }
        return this.randomInteger(args[0], args[1]);
      }
      if (name === "range") {
        if (args.length !== 1 || typeof args[0] !== "string") {
          throw this.error('range() expects a string like "10-250"');
        }
        const match = args[0].match(/^\s*(-?\d+)\s*-\s*(-?\d+)\s*$/u);
        if (!match) {
          throw this.error('range() expects a string like "10-250"');
        }
        return this.randomInteger(Number(match[1]), Number(match[2]));
      }
      throw this.error(`Unknown function ${name}()`);
    }

    randomInteger(first, second) {
      const minimum = this.toInteger(first);
      const maximum = this.toInteger(second);
      if (minimum > maximum) {
        throw this.error("Random range minimum must not exceed its maximum");
      }
      if (!Number.isSafeInteger(maximum - minimum + 1)) {
        throw this.error("Random range is outside JavaScript's safe numeric range");
      }
      return minimum + Math.floor(Math.random() * (maximum - minimum + 1));
    }

    toInteger(value) {
      if (typeof value === "number" && Number.isFinite(value)) {
        const integer = Math.trunc(value);
        if (Number.isSafeInteger(integer)) {
          return integer;
        }
      } else if (typeof value === "string" && /^[+-]?\d+$/u.test(value.trim())) {
        const integer = Number(value.trim());
        if (Number.isSafeInteger(integer)) {
          return integer;
        }
      }
      throw this.error("Random integer functions need safe integer arguments");
    }

    consumeSeparator() {
      if (this.current.kind === "," || this.current.kind === ";") {
        this.advance();
      }
    }
  }

  function parse(source) {
    if (typeof source !== "string") {
      throw new TypeError("KEA source must be a string");
    }
    return new Parser(source).parse();
  }

  function locationAt(source, position) {
    const characters = Array.from(source);
    let line = 1;
    let column = 1;
    for (let index = 0; index < Math.min(position, characters.length); index += 1) {
      if (characters[index] === "\n") {
        line += 1;
        column = 1;
      } else {
        column += 1;
      }
    }
    return { line, column };
  }

  window.KeaParser = Object.freeze({ parse, KeaParseError, locationAt });
})();
