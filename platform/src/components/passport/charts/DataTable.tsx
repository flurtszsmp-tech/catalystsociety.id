import { useTr } from '@/lib/i18n/pp';

/** Data grafik sebagai tabel, untuk pembaca layar dan siapa pun yang ingin angka pastinya. */
export function DataTable({
  caption,
  head,
  rows,
}: {
  caption: string;
  head: string[];
  rows: (string | number)[][];
}) {
  const tr = useTr();
  return (
    <details className="ps2-chart-table">
      <summary>{tr('Lihat data sebagai tabel')}</summary>
      <div className="ps2-chart-table-wrap">
        <table>
          <caption className="sr-only">{tr(caption)}</caption>
          <thead>
            <tr>
              {head.map((h) => (
                <th key={h} scope="col">
                  {tr(h)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (
                  <td key={j}>{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
