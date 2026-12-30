import { useState } from 'react';
export function Search() {
  const [rows, setRows] = useState<{ id: string; first_name: string; last_name: string }[]>([]);
  const find = async (name: string) => setRows(await (await fetch(`/patients?name=${encodeURIComponent(name)}`)).json());
  const save = () => {
    const csv = rows.map((r) => Object.values(r).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'patients.csv';
    a.click();
  };
  return <><input onChange={(e) => find(e.target.value)} /><button onClick={save}>Download</button>{rows.map((r) => <a key={r.id} href={`/p/${r.id}`}>{r.first_name} {r.last_name}</a>)}</>;
}
