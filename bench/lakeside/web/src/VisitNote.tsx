import { useState } from 'react';
export function VisitNote({ id }: { id: string }) {
  const key = `visit-${id}`;
  const [note, setNote] = useState(localStorage.getItem(key) ?? '');
  const change = (text: string) => { setNote(text); localStorage.setItem(key, text); };
  const dictate = () => {
    const Recognition = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
    const mic = new Recognition();
    mic.onresult = (e: any) => change(`${note} ${e.results[0][0].transcript}`);
    mic.start();
  };
  const save = () => fetch(`/visits/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ note }) });
  return <><textarea value={note} onChange={(e) => change(e.target.value)} /><button onClick={dictate}>Dictate</button><button onClick={save}>Save</button></>;
}
