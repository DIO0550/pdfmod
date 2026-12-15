import { dirname, isAbsolute, relative, resolve, sep } from "node:path";

const packages = resolve(import.meta.dirname, "../../packages");
const layers = [
  ["utils", "ext"],
  ["pdf"],
  ["lexer"],
  ["objects"],
  ["xref"],
  ["document", "content-stream"],
];

function coreLevel(layer) {
  return layers.findIndex((group) => group.includes(layer));
}

function packageError(pkg, isTest, specifier) {
  if (pkg === "core") {
    if (isTest && specifier === "vitest") {
      return;
    }
    return "core はパッケージ内の相対パスだけを参照できます。";
  }
  if (isAbsolute(specifier) || specifier.startsWith("@pdfmod/core/")) {
    return "core の公開 API を @pdfmod/core から参照してください。";
  }
}

function dependencyError(file, specifier) {
  const path = relative(packages, file).split(sep);
  const [pkg, , source] = path;
  const isTest = path.includes("__tests__");
  if (!specifier.startsWith(".")) {
    return packageError(pkg, isTest, specifier);
  }

  const target = resolve(dirname(file), specifier);
  const parts = relative(resolve(packages, pkg, "src"), target).split(sep);
  const [destination] = parts;
  if (destination === "..") {
    return "相対パスでパッケージの src 外を参照できません。";
  }
  if (isTest) {
    return;
  }
  if (parts.includes("__tests__")) {
    return "実装からテスト用モジュールを参照できません。";
  }
  if (pkg !== "core") {
    return;
  }
  const targetLevel = coreLevel(destination);
  if (targetLevel < 0) {
    return "core の依存先は rules/architecture.md の層から選んでください。";
  }
  if (source === "index.ts") {
    return;
  }
  if (coreLevel(source) < targetLevel) {
    return `core の逆依存です（${source} → ${destination}）。共通処理を下位層に置くか、引数で渡してください。`;
  }
}

function isGlobalReference(sourceCode, node) {
  // Oxlint は既知のグローバルと、環境設定にない require などの未解決参照を別々に管理する。
  if (sourceCode.isGlobalReference(node)) {
    return true;
  }
  return sourceCode.scopeManager.globalScope.through.some(
    (reference) => reference.identifier === node,
  );
}

function literalValue(node) {
  const isStaticTemplate =
    node.type === "TemplateLiteral" && node.expressions.length === 0;
  return isStaticTemplate ? node.quasis[0].value.cooked : node.value;
}

function create(context) {
  function check(node) {
    if (!node) {
      return;
    }
    const specifier = literalValue(node);
    if (typeof specifier !== "string") {
      context.report({
        node,
        message: "依存先を検査できる文字列リテラルで指定してください。",
      });
      return;
    }
    const message = dependencyError(context.filename, specifier);
    if (message) {
      context.report({ node, message });
    }
  }

  return {
    ImportDeclaration: (node) => check(node.source),
    ExportNamedDeclaration: (node) => check(node.source),
    ExportAllDeclaration: (node) => check(node.source),
    ImportExpression: (node) => check(node.source),
    TSImportType: (node) => check(node.source),
    TSExternalModuleReference: (node) => check(node.expression),
    CallExpression(node) {
      const isRequire =
        node.callee.type === "Identifier" && node.callee.name === "require";
      if (isRequire && isGlobalReference(context.sourceCode, node.callee)) {
        check(node.arguments[0]);
      }
    },
  };
}

function coreEnvironment(context) {
  const restricted = new Set(context.options);

  function checkProperty(key, computed) {
    const name = computed ? literalValue(key) : (key.name ?? key.value);
    if (restricted.has(name)) {
      context.report({
        node: key,
        message: `core から globalThis.${name} を参照できません。`,
      });
    }
  }

  function checkGlobalObject(node) {
    const { parent } = node;
    if (parent.type === "MemberExpression" && parent.object === node) {
      checkProperty(parent.property, parent.computed);
      return;
    }
    const pattern =
      parent.type === "VariableDeclarator" ? parent.id : parent.left;
    if (pattern?.type !== "ObjectPattern") {
      return;
    }
    for (const property of pattern.properties) {
      if (property.type === "Property") {
        checkProperty(property.key, property.computed);
      }
    }
  }

  function rejectJsx(node) {
    context.report({
      node,
      message:
        "JSX は react/jsx-runtime に依存するため React 側に置いてください。",
    });
  }

  return {
    JSXElement: rejectJsx,
    JSXFragment: rejectJsx,
    Identifier(node) {
      if (node.name !== "globalThis" && !restricted.has(node.name)) {
        return;
      }
      if (!isGlobalReference(context.sourceCode, node)) {
        return;
      }
      if (node.name === "globalThis") {
        checkGlobalObject(node);
        return;
      }
      context.report({
        node,
        message: `core からグローバルの ${node.name} を参照できません。`,
      });
    },
  };
}

export default {
  meta: { name: "pdfmod" },
  rules: {
    "dependency-direction": { create },
    "core-environment": {
      meta: {
        schema: { type: "array", items: { type: "string" }, minItems: 1 },
      },
      create: coreEnvironment,
    },
  },
};
