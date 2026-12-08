import "server-only";
import ExcelJS from "exceljs";
import Papa from "papaparse";

/** Parses an uploaded .xlsx or .csv into a grid of strings (first row = headers). */
export async function parseUpload(fileName: string, bytes: ArrayBuffer): Promise<string[][]> {
  if (/\.csv$/i.test(fileName)) {
    const text = new TextDecoder().decode(bytes);
    const parsed = Papa.parse<string[]>(text, { skipEmptyLines: true });
    return parsed.data.map((r) => r.map((c) => String(c ?? "")));
  }
  if (/\.xlsx$/i.test(fileName)) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(bytes);
    const ws = wb.worksheets[0];
    if (!ws) return [];
    const rows: string[][] = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      const out: string[] = [];
      row.eachCell({ includeEmpty: true }, (cell, col) => {
        out[col - 1] = cell.text ?? "";
      });
      rows.push(Array.from(out, (c) => c ?? ""));
    });
    return rows;
  }
  throw new Error("Upload a .xlsx or .csv file");
}
