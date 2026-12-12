const resolveSpelling = ({ options, exactOnly }, raw) => {
  const exact = options.get(raw);
  if (exact !== void 0 || exactOnly) {
    return {
      option: exact,
      spelling: raw
    };
  }
  const equals = raw.indexOf("=", 2);
  const spelling = equals === -1 ? raw : raw.slice(0, equals);
  const option = equals === -1 ? void 0 : options.get(spelling);
  if (option !== void 0 || raw[1] === "-") {
    return {
      option,
      spelling
    };
  }
};
const resolvePart = (raw, offset, options, single) => {
  const end = single ? single.spelling.length : offset + (raw.codePointAt(offset) > 65535 ? 2 : 1);
  const spelling = single ? single.spelling : `-${raw.slice(offset, end)}`;
  const option = single ? single.option : options.get(spelling);
  let attached;
  if (raw[end] === "=") {
    attached = raw.slice(end + 1);
  } else if (option?.takesValue && end < raw.length) {
    attached = raw.slice(end);
  }
  return {
    end,
    spelling,
    option,
    attached
  };
};
const takeValue = (args, index, attached) => {
  if (attached !== void 0) {
    return {
      value: attached,
      valueIndex: index
    };
  }
  const next = index + 1 < args.length ? args[index + 1] : void 0;
  const value = next === "--" ? void 0 : next;
  return {
    value,
    valueIndex: value === void 0 ? void 0 : index + 1
  };
};
function* scan(args, grammar, start = 0) {
  for (let index = start; index < args.length; index += 1) {
    const raw = args[index];
    if (raw === "--") {
      yield {
        kind: "end",
        raw,
        index
      };
      return;
    }
    if (raw.length < 2 || raw[0] !== "-") {
      yield {
        kind: "argument",
        raw,
        index
      };
      continue;
    }
    const single = resolveSpelling(grammar, raw);
    for (let offset = raw[1] === "-" ? 2 : 1; offset < raw.length; ) {
      const {
        end,
        spelling,
        option,
        attached
      } = resolvePart(raw, offset, grammar.options, single);
      if (option?.takesValue) {
        const { value, valueIndex } = takeValue(args, index, attached);
        yield {
          kind: "value",
          raw,
          index,
          offset,
          spelling,
          name: option.name,
          value,
          valueIndex
        };
        index = valueIndex ?? index;
        break;
      }
      yield option === void 0 ? {
        kind: "unknown",
        raw,
        index,
        offset,
        spelling,
        value: attached
      } : {
        kind: "switch",
        raw,
        index,
        offset,
        spelling,
        name: option.name,
        value: attached
      };
      if (single || attached !== void 0) {
        break;
      }
      offset = end;
    }
  }
}

const kebabPattern = new RegExp("(?<=[\\p{Lowercase}\\p{N}]\\p{M}*)(?=[\\p{Uppercase}\\p{Lt}])|(?<=[\\p{Uppercase}\\p{Lt}]\\p{M}*)(?=[\\p{Uppercase}\\p{Lt}]\\p{M}*\\p{Lowercase})", "gu");
const hasUpperCasePattern = /[\p{Uppercase}\p{Lt}]/u;
const flagNameToKebab = (name) => hasUpperCasePattern.test(name) ? name.replaceAll(kebabPattern, "-").toLowerCase() : name.toLowerCase();

const isShort = (name) => /^.$/u.test(name);
const parseBoolean = (value) => {
  if (value === "true") {
    return true;
  }
  if (value === "false") {
    return false;
  }
  throw new TypeError("Expected true or false");
};
const prepareField = (name, definition) => {
  const config = typeof definition === "object" && "type" in definition ? definition : { type: definition };
  const { type, alias } = config;
  if (alias !== void 0 && (!isShort(alias) || /[-=\s]/u.test(alias))) {
    throw new TypeError(`Invalid alias for ${name}: ${alias}`);
  }
  const multiple = typeof type !== "function";
  const convert = multiple ? type[0] : type;
  return {
    name,
    alias,
    convert: convert === Boolean ? parseBoolean : convert,
    multiple,
    takesValue: convert !== Boolean,
    fallback: config.default
  };
};
const prepareFlags = (schema) => {
  const options = /* @__PURE__ */ new Map();
  const defaults = [];
  const register = (spelling, field) => {
    if (options.has(spelling)) {
      throw new TypeError(`Duplicate option: ${spelling}`);
    }
    options.set(spelling, field);
  };
  for (const [name, definition] of Object.entries(schema)) {
    if (!name || /^-|[\s=]/u.test(name)) {
      throw new TypeError(`Invalid option name: ${name}`);
    }
    const field = prepareField(name, definition);
    if (isShort(name)) {
      register(`-${name}`, field);
    } else {
      register(`--${name}`, field);
      const kebab = flagNameToKebab(name);
      if (kebab !== name) {
        register(`--${kebab}`, field);
      }
    }
    if (field.alias !== void 0) {
      register(`-${field.alias}`, field);
    }
    if (field.multiple || field.fallback !== void 0) {
      defaults.push(field);
    }
  }
  return {
    schema,
    options,
    defaults
  };
};
const convertValue = (token, convert) => {
  const { value } = token;
  if (token.kind === "switch") {
    return convert(value ?? "true");
  }
  if (value === void 0) {
    throw new TypeError("Missing value");
  }
  const result = convert(value);
  if (convert === Number && (!value.trim() || !Number.isFinite(result))) {
    throw new TypeError("Expected a finite number");
  }
  return result;
};
const assign = (flags, field, token) => {
  const { name } = field;
  try {
    const value = convertValue(token, field.convert);
    if (field.multiple) {
      (flags[name] ??= []).push(value);
    } else {
      flags[name] = value;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw Object.assign(new TypeError(`${token.spelling}: ${message}`, { cause: error }), { token });
  }
};
const parseTokens = (grammar, args, tokens = scan(args, grammar)) => {
  const flags = /* @__PURE__ */ Object.create(null);
  const positionals = [];
  const unknown = [];
  let rest = [];
  for (const token of tokens) {
    switch (token.kind) {
      case "argument": {
        positionals.push(token.raw);
        break;
      }
      case "end": {
        rest = args.slice(token.index + 1);
        break;
      }
      case "unknown": {
        unknown.push(token);
        break;
      }
      default: {
        assign(flags, grammar.options.get(token.spelling), token);
      }
    }
  }
  for (const { name, fallback } of grammar.defaults) {
    if (!Object.hasOwn(flags, name)) {
      flags[name] = typeof fallback === "function" ? fallback() : fallback === void 0 ? [] : fallback;
    }
  }
  return {
    flags,
    positionals,
    rest,
    unknown
  };
};
const createParser = (schema) => {
  const grammar = prepareFlags(schema);
  return (args) => parseTokens(grammar, args);
};
const typeFlag = (schema, args) => createParser(schema)(args);

const withNegation = (grammar) => {
  const options = new Map(grammar.options);
  for (const [spelling, field] of grammar.options) {
    if (!field.takesValue && spelling.startsWith("--")) {
      const negative = `--no-${spelling.slice(2)}`;
      if (!options.has(negative)) {
        options.set(negative, {
          ...field,
          convert: (value) => !field.convert(value)
        });
      }
    }
  }
  return {
    ...grammar,
    options
  };
};

const schemaToParser = (schema) => ((value) => {
  const result = schema["~standard"].validate(value);
  if ("then" in result) {
    result.catch(() => {
    });
    throw new TypeError("Async schemas are not supported");
  }
  if (result.issues) {
    throw new Error(result.issues[0]?.message ?? "Validation failed");
  }
  return result.value;
});

export { createParser, flagNameToKebab, parseTokens, prepareFlags, scan, schemaToParser, typeFlag, withNegation };
