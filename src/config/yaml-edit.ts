import { isMap, isScalar, parseDocument } from "yaml";

export type YamlPath = Array<string | number>;

export function readYamlValue(content: string, path: YamlPath): unknown {
  const document = parseDocument(content, { uniqueKeys: false, prettyErrors: true, strict: false });
  if (document.errors.length > 0) throw new Error("This YAML file has syntax errors and cannot be edited yet.");
  return document.getIn(path);
}

export function readYamlMapEntries(content: string, path: YamlPath): Array<[string, unknown]> {
  const document = parseDocument(content, { uniqueKeys: false, prettyErrors: true, strict: false });
  if (document.errors.length > 0) throw new Error("This YAML file has syntax errors and cannot be edited yet.");
  const node = document.getIn(path, true);
  if (!isMap(node)) return [];
  return node.items.flatMap((pair) => {
    if (!isScalar(pair.key)) return [];
    const valueNode = pair.value as { toJSON?: () => unknown } | null | undefined;
    const value = valueNode && typeof valueNode.toJSON === "function" ? valueNode.toJSON() : valueNode ?? null;
    return [[String(pair.key.value), value] as [string, unknown]];
  });
}

function hasDuplicateAtPath(document: ReturnType<typeof parseDocument>, path: YamlPath): boolean {
  let current: unknown = document.contents;
  for (const segment of path) {
    if (!isMap(current)) return false;
    const matches = current.items.filter((pair) => isScalar(pair.key) && String(pair.key.value) === String(segment));
    if (matches.length > 1) return true;
    if (matches.length === 0) return false;
    current = matches[0].value;
  }
  return false;
}

export function updateYamlValue(content: string, path: YamlPath, value: unknown): string {
  if (path.length === 0) throw new Error("A configuration setting path is required.");
  const document = parseDocument(content, { uniqueKeys: false, prettyErrors: true, strict: false });
  if (document.errors.length > 0) throw new Error("This YAML file has syntax errors and cannot be edited yet.");
  for (let index = 1; index <= path.length; index += 1) {
    if (hasDuplicateAtPath(document, path.slice(0, index))) {
      throw new Error("This setting is duplicated in the YAML file. Resolve the duplicate manually before editing it.");
    }
  }
  document.setIn(path, value);
  const output = document.toString({ lineWidth: 0 });
  const check = parseDocument(output, { uniqueKeys: false, prettyErrors: true, strict: false });
  if (check.errors.length > 0) throw new Error("The updated YAML could not be validated. The original content was kept.");
  return output;
}

export function deleteYamlValue(content: string, path: YamlPath): string {
  if (path.length === 0) throw new Error("A configuration setting path is required.");
  const document = parseDocument(content, { uniqueKeys: false, prettyErrors: true, strict: false });
  if (document.errors.length > 0) throw new Error("This YAML file has syntax errors and cannot be edited yet.");
  const parentPath = path.slice(0, -1);
  for (let index = 1; index < path.length; index += 1) {
    if (hasDuplicateAtPath(document, path.slice(0, index))) {
      throw new Error("This setting is nested under a duplicated YAML mapping. Resolve the duplicate manually before editing it.");
    }
  }
  const key = path[path.length - 1];
  const parent = document.getIn(parentPath, true);
  if (!isMap(parent)) return content;
  const matches = parent.items.filter((pair) => isScalar(pair.key) && String(pair.key.value) === String(key));
  if (matches.length > 1) throw new Error("This setting is duplicated in the YAML file. Resolve the duplicate manually before editing it.");
  if (matches.length === 0) return content;
  parent.delete(key);
  const output = document.toString({ lineWidth: 0 });
  const check = parseDocument(output, { uniqueKeys: false, prettyErrors: true, strict: false });
  if (check.errors.length > 0) throw new Error("The updated YAML could not be validated. The original content was kept.");
  return output;
}
