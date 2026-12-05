import { z } from "../../lib/validation.mjs";

export const commercialCsvLimits = { bytes: 128 * 1024, rows: 100, columns: 32, cell: 1024 } as const;

export type CommercialCsvDelimiter = "," | ";";
type CsvRow = { line: number; cells: string[] };
export type CommercialCsv = { headers: string[]; rows: CsvRow[]; delimiter: CommercialCsvDelimiter };
type ParseResult = { ok: true; value: CommercialCsv } | { ok: false; error: string };

function detectDelimiter(text: string): CommercialCsvDelimiter {
  let quoted = false;
  let commas = 0;
  let semicolons = 0;

  for (const char of text) {
    if (char === '"') quoted = !quoted;
    if (quoted) continue;
    if (char === ",") commas++;
    if (char === ";") semicolons++;
    if (char === "\n" || char === "\r") break;
  }

  return semicolons > commas ? ";" : ",";
}

export function parseCommercialCsv(text: string, separator?: CommercialCsvDelimiter): ParseResult {
  const { bytes, rows: maxRows, columns, cell: maxCellLength } = commercialCsvLimits;
  if (text.length > bytes || new TextEncoder().encode(text).length > bytes) {
    return { ok: false, error: "O arquivo CSV deve ter até 128 KiB." };
  }
  if (text.includes("\0")) return { ok: false, error: "Envie um arquivo CSV em UTF-8." };

  const source = text.replace(/^\uFEFF/u, "");
  const delimiter = separator ?? detectDelimiter(source.trimStart());
  const records: CsvRow[] = [];
  let cells: string[] = [];
  let cell = "";
  let line = 1;
  let recordLine = 1;
  let quoted = false;
  let closedQuote = false;

  function finishField() {
    cells.push(cell);
    cell = "";
    closedQuote = false;
  }

  function finishRecord(): ParseResult | undefined {
    finishField();
    if (cells.length > columns) return { ok: false, error: `A linha ${recordLine} excede ${columns} colunas.` };
    if (cells.some((value) => value.trim())) {
      if (records.length > maxRows) return { ok: false, error: `Importe até ${maxRows} linhas por arquivo.` };
      records.push({ line: recordLine, cells });
    }
    cells = [];
  }

  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    const newline = char === "\n" || char === "\r";
    if (newline && char === "\r" && source[index + 1] === "\n") index++;

    if (quoted) {
      if (char === '"' && source[index + 1] === '"') {
        cell += '"';
        index++;
      } else if (char === '"') {
        quoted = false;
        closedQuote = true;
      } else {
        cell += newline ? "\n" : char;
        if (newline) line++;
      }
    } else if (newline) {
      const error = finishRecord();
      if (error) return error;
      recordLine = ++line;
    } else if (char === delimiter) {
      finishField();
      if (cells.length >= columns) return { ok: false, error: `A linha ${recordLine} excede ${columns} colunas.` };
    } else if (char === '"' && !cell && !closedQuote) {
      quoted = true;
    } else if (closedQuote || char === '"') {
      return { ok: false, error: `Revise as aspas na linha ${line}.` };
    } else {
      cell += char;
    }

    if (cell.length > maxCellLength) return { ok: false, error: `Uma célula da linha ${recordLine} excede ${maxCellLength} caracteres.` };
  }

  if (quoted) return { ok: false, error: `Feche as aspas da linha ${recordLine}.` };
  const error = finishRecord();
  if (error) return error;
  const [header, ...rows] = records;
  if (!header) return { ok: false, error: "Inclua uma linha de cabeçalho no CSV." };
  if (!rows.length) return { ok: false, error: "Inclua pelo menos uma linha de dados abaixo do cabeçalho." };
  return { ok: true, value: { delimiter, headers: header.cells.map((value) => value.trim()), rows } };
}

const httpAddress = z.url({ protocol: /^https?$/u }).refine((address) => {
  const url = new URL(address);
  return !url.username && !url.password;
});
const emailAddress = z.email();

const fieldLimits = {
  name: 90,
  email: 254,
  company: 120,
  phone: 40,
  source: 80,
  segment: 80,
  location: 120,
  website: 300,
  linkedin: 300,
  tags: 320,
} as const;

export type CommercialCsvField = keyof typeof fieldLimits;
export type LeadCsvMapping = Partial<Record<CommercialCsvField, number>>;
export type CommercialCsvLead = Record<Exclude<CommercialCsvField, "tags">, string> & { tags: string[] };

export function previewLeadCsv(csv: CommercialCsv, mapping: LeadCsvMapping, existingEmails: Iterable<string> = []) {
  const rows: { line: number; lead: CommercialCsvLead }[] = [];
  const errors: { line: number; message: string }[] = [];
  const fields = Object.keys(fieldLimits) as CommercialCsvField[];

  if (typeof mapping.name !== "number") {
    errors.push({ line: 1, message: "Selecione a coluna com o nome do lead." });
    return { rows, errors };
  }
  const indexes = Object.values(mapping);
  if (indexes.some((index) => !Number.isInteger(index) || index < 0 || index >= csv.headers.length) ||
      new Set(indexes).size !== indexes.length || Object.keys(mapping).some((key) => !Object.hasOwn(fieldLimits, key))) {
    errors.push({ line: 1, message: "Mapeie cada campo para uma coluna diferente do CSV." });
    return { rows, errors };
  }

  const seen = new Set(Array.from(existingEmails, (email) => email.trim().toLowerCase()));
  for (const { line, cells } of csv.rows) {
    if (cells.length !== csv.headers.length) {
      errors.push({ line, message: "A quantidade de colunas difere do cabeçalho." });
      continue;
    }

    const leadFields = Object.fromEntries(fields.map((field) => {
      const column = mapping[field];
      return [field, column === undefined ? "" : (cells[column] ?? "").trim()];
    })) as Record<CommercialCsvField, string>;
    const oversized = fields.find((field) => leadFields[field].length > fieldLimits[field]);
    if (oversized) {
      const header = csv.headers[mapping[oversized] as number];
      errors.push({ line, message: header ? `A coluna “${header}” excede ${fieldLimits[oversized]} caracteres.` : `Uma coluna excede ${fieldLimits[oversized]} caracteres.` });
      continue;
    }
    if (!leadFields.name) {
      errors.push({ line, message: "Informe o nome do lead." });
      continue;
    }

    const email = leadFields.email.toLowerCase();
    if (email && !emailAddress.safeParse(email).success) {
      errors.push({ line, message: "Informe um endereço de e-mail válido." });
      continue;
    }
    if (email && seen.has(email)) {
      errors.push({ line, message: "Já existe um lead com este e-mail no arquivo ou no espaço." });
      continue;
    }
    if ([leadFields.website, leadFields.linkedin].some((value) => value && !httpAddress.safeParse(value).success)) {
      errors.push({ line, message: "Informe links completos que comecem com http:// ou https://." });
      continue;
    }

    const tags = [...new Set(leadFields.tags.split(/[|,]/u).map((tag) => tag.trim()).filter(Boolean))];
    if (tags.length > 8 || tags.some((tag) => tag.length > 32)) {
      errors.push({ line, message: "Informe até 8 etiquetas com até 32 caracteres cada." });
      continue;
    }
    if (email) seen.add(email);
    rows.push({ line, lead: { ...leadFields, email, tags } });
  }

  return { rows, errors };
}

type CsvValue = string | number | null | undefined;

function serializeField(value: CsvValue) {
  const text = String(value ?? "");
  const formula = typeof value === "string" &&
    (/^[\t\r\n]/u.test(text) || /^[\s\u200B-\u200F\u202A-\u202E\u2060-\u206F]*[=+\-@＝＋－＠]/u.test(text));
  return `"${formula ? "'" : ""}${text.replaceAll('"', '""')}"`;
}

export function serializeCommercialCsv(headers: readonly string[], rows: readonly (readonly CsvValue[])[], delimiter: CommercialCsvDelimiter = ";") {
  const encode = (row: readonly CsvValue[]) => row.map(serializeField).join(delimiter);
  return `\uFEFF${[encode(headers), ...rows.map(encode)].join("\r\n")}\r\n`;
}
