import { deflateRawSync } from 'node:zlib';
import { readSpreadsheet, SpreadsheetError } from './spreadsheet';

/** Un .xlsx mínimo: un zip con sus ficheros comprimidos. */
function zip(files: Record<string, string>): Buffer {
  const parts: Buffer[] = [];
  const index: Buffer[] = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = deflateRawSync(Buffer.from(text));
    const n = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(Buffer.byteLength(text), 22);
    local.writeUInt16LE(n.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(Buffer.byteLength(text), 24);
    entry.writeUInt16LE(n.length, 28);
    entry.writeUInt32LE(at, 42);
    parts.push(local, n, data);
    index.push(entry, n);
    at += 30 + n.length + data.length;
  }
  const dir = Buffer.concat(index);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(index.length / 2, 8);
  end.writeUInt16LE(index.length / 2, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, dir, end]);
}

const book = (sheets: string, rows: string, extra = '') =>
  zip({
    'xl/workbook.xml': `<workbook xmlns:r="r"><sheets>${sheets}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels':
      '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>',
    'xl/sharedStrings.xml':
      '<sst><si><t>Nombre</t></si><si><r><t>Ana </t></r><r><t>&amp; Luis</t></r></si></sst>',
    'xl/worksheets/sheet1.xml': `<worksheet><sheetData>${rows}</sheetData>${extra}</worksheet>`,
    'xl/worksheets/sheet2.xml':
      '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Oculta no</t></is></c></row></sheetData></worksheet>',
  });
const ONE = '<sheet name="Lista" sheetId="1" r:id="rId1"/>';

describe('readSpreadsheet', () => {
  it('lee textos compartidos, escritos en la celda y números largos', () => {
    const { rows, sheet, others } = readSpreadsheet(
      book(
        `${ONE}<sheet name="Finca" sheetId="2" r:id="rId2"/>`,
        '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>Móvil</t></is></c></row>' +
          '<row r="3"><c r="A3" t="s"><v>1</v></c><c r="C3"><v>6.00111222E8</v></c></row>',
      ),
    );
    expect(rows[0]).toEqual(['Nombre', '', 'Móvil']);
    // La fila vacía cuenta: los avisos dicen el número que se ve en Excel.
    expect(rows[2]).toEqual(['Ana & Luis', '', '600111222']);
    expect([sheet, others]).toEqual(['Lista', ['Finca']]);
  });

  it('se salta las hojas ocultas', () => {
    const { rows, others } = readSpreadsheet(
      book(
        '<sheet name="Lista" sheetId="1" state="hidden" r:id="rId1"/><sheet name="Finca" sheetId="2" r:id="rId2"/>',
        '<row r="1"><c r="A1" t="s"><v>0</v></c></row>',
      ),
    );
    expect(rows).toEqual([['Oculta no']]);
    expect(others).toEqual([]);
  });

  it('repite en cada fila lo que está en celdas combinadas', () => {
    const { rows } = readSpreadsheet(
      book(
        ONE,
        '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1"><v>1</v></c></row><row r="2"><c r="B2"><v>2</v></c></row>',
        '<mergeCells count="1"><mergeCell ref="A1:A2"/></mergeCells>',
      ),
    );
    expect(rows).toEqual([
      ['Nombre', '1'],
      ['Nombre', '2'],
    ]);
  });

  it('lee CSV con punto y coma, comillas y la codificación de Excel', () => {
    const { rows, sheet } = readSpreadsheet(
      Buffer.from(
        'Nombre;Notas\r\nBegoña;"Mesa 1; junto a ""Pepe"""',
        'latin1',
      ),
    );
    expect(rows).toEqual([
      ['Nombre', 'Notas'],
      ['Begoña', 'Mesa 1; junto a "Pepe"'],
    ]);
    expect(sheet).toBeNull();
  });

  it('dice qué hacer con lo que no se puede leer', () => {
    for (const file of [
      Buffer.from('d0cf11e0a1b11ae1', 'hex'),
      Buffer.from('%PDF-1.7 hola'),
      Buffer.alloc(0),
      Buffer.from('504b030400000000', 'hex'),
    ])
      expect(() => readSpreadsheet(file)).toThrow(SpreadsheetError);
  });
});
