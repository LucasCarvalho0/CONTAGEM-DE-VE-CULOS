import ExcelJS from 'exceljs';

export interface ExportRow { sequence: number; block: string; vin: string; countLabel?: string; countDate?: string }
export interface ExportSession {
  label: string; date: string; start: string; end: string; blocks: { name: string; count: number }[];
}

const NAVY = 'FF0B2545';
const SOFT = 'FFEFF6FF';
const BORDER = { style: 'thin' as const, color: { argb: 'FFCBD5E1' } };
const box = { top: BORDER, left: BORDER, bottom: BORDER, right: BORDER };

export class ExcelExportService {
  async build(opts: { rows: ExportRow[]; sessions: ExportSession[]; multi: boolean }): Promise<Buffer> {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Contagem de Veículos';

    // Aba 1 — Veículos
    const ws = wb.addWorksheet('Veículos');
    const cols = opts.multi
      ? [
          { header: 'CONTAGEM', key: 'countLabel', width: 14 },
          { header: 'DATA', key: 'countDate', width: 14 },
          { header: 'Nº', key: 'sequence', width: 8 },
        ]
      : [{ header: 'Nº', key: 'sequence', width: 8 }];
    ws.columns = [...cols, { header: 'BLOCO', key: 'block', width: 14 }, { header: 'CHASSI', key: 'vin', width: 26 }];
    const head = ws.getRow(1);
    head.height = 22;
    head.eachCell((c) => {
      c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
      c.alignment = { vertical: 'middle', horizontal: 'center' };
      c.border = box;
    });
    opts.rows.forEach((r, i) => {
      const row = ws.addRow({ ...r, vin: String(r.vin) });
      row.eachCell((c) => {
        c.border = box;
        if (i % 2 === 1) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SOFT } };
      });
      row.getCell('vin').numFmt = '@';
      row.getCell('sequence').alignment = { horizontal: 'center' };
    });
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columnCount } };

    // Aba 2 — Resumo
    const rs = wb.addWorksheet('Resumo');
    rs.columns = opts.multi
      ? [{ width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }]
      : [{ width: 26 }, { width: 22 }];
    const title = (cell: ExcelJS.Cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
      cell.border = box;
    };

    if (!opts.multi && opts.sessions[0]) {
      const s = opts.sessions[0];
      const total = s.blocks.reduce((n, b) => n + b.count, 0);
      const info: [string, string | number][] = [
        ['Data da contagem', s.date], ['Horário de início', s.start], ['Horário de encerramento', s.end || 'Em andamento'],
        ['Total de veículos', total], ['Total de blocos distintos', s.blocks.length],
      ];
      info.forEach(([k, v]) => {
        const row = rs.addRow([k, v]);
        row.getCell(1).font = { bold: true };
        row.eachCell((c) => (c.border = box));
        row.getCell(2).alignment = { horizontal: 'right' };
      });
      rs.addRow([]);
      const h = rs.addRow(['BLOCO', 'QUANTIDADE']);
      h.eachCell(title);
      s.blocks.forEach((b, i) => {
        const r = rs.addRow([b.name, b.count]);
        r.eachCell((c) => {
          c.border = box;
          if (i % 2 === 1) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SOFT } };
        });
        r.getCell(2).alignment = { horizontal: 'right' };
      });
      const t = rs.addRow(['TOTAL GERAL', total]);
      t.eachCell((c) => { c.font = { bold: true }; c.border = box; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } }; });
      t.getCell(2).alignment = { horizontal: 'right' };
    } else {
      rs.addRow(['CONTAGEM', 'DATA', 'BLOCO', 'QUANTIDADE']).eachCell(title);
      let grand = 0;
      opts.sessions.forEach((s) => s.blocks.forEach((b, i) => {
        grand += b.count;
        const r = rs.addRow([s.label, s.date, b.name, b.count]);
        r.eachCell((c) => {
          c.border = box;
          if (i % 2 === 1) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SOFT } };
        });
      }));
      const t = rs.addRow(['TOTAL GERAL', '', '', grand]);
      t.eachCell((c) => { c.font = { bold: true }; c.border = box; });
    }

    return Buffer.from(await wb.xlsx.writeBuffer());
  }
}
