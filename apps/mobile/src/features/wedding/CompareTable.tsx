import type { ReactNode } from 'react';

export interface CompareColumn {
  id: string;
  head: ReactNode;
  foot?: ReactNode;
}
export interface CompareRow {
  label: string;
  cells: ReactNode[];
}

/**
 * Cosas lado a lado. En el móvil cada dato lleva su título encima, para que
 * quepan tres columnas; si hay más, se desliza.
 */
export function CompareTable({
  label,
  columns,
  rows,
}: {
  label: string;
  columns: CompareColumn[];
  rows: CompareRow[];
}) {
  const width = {
    gridTemplateColumns: `repeat(${columns.length}, minmax(112px, 1fr))`,
  };
  return (
    <div className="bodas-card bodas-compare" tabIndex={0} aria-label={label}>
      <table>
        <thead>
          <tr style={width}>
            <td />
            {columns.map((c) => (
              <th key={c.id} scope="col">
                {c.head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} style={width}>
              <th scope="row">{r.label}</th>
              {r.cells.map((c, i) => (
                <td key={columns[i].id}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
        {columns.some((c) => c.foot) && (
          <tfoot>
            <tr style={width}>
              <td />
              {columns.map((c) => (
                <td key={c.id}>{c.foot}</td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
