import { useRef, useState } from 'react';
import type { MouseEvent } from 'react';

function luminance(event: MouseEvent<HTMLCanvasElement>) {
  const canvas = event.currentTarget;
  const bounds = canvas.getBoundingClientRect();
  const x = Math.floor((event.clientX - bounds.left) * canvas.width / bounds.width);
  const y = Math.floor((event.clientY - bounds.top) * canvas.height / bounds.height);
  const w = Math.min(5, canvas.width), h = Math.min(5, canvas.height);
  const patch = canvas.getContext('2d')!.getImageData(
    Math.max(0, Math.min(x - 2, canvas.width - w)), Math.max(0, Math.min(y - 2, canvas.height - h)), w, h);
  const linear = (v: number) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  let sum = 0;
  for (let i = 0; i < patch.data.length; i += 4) {
    sum += .2126 * linear(patch.data[i]! / 255) + .7152 * linear(patch.data[i + 1]! / 255)
      + .0722 * linear(patch.data[i + 2]! / 255);
  }
  return sum / (w * h);
}

export function DaylightMatch({ capture, balance }: {
  capture: (canvas: HTMLCanvasElement) => void; balance: (scale: number) => void;
}) {
  const photo = useRef<HTMLCanvasElement>(null), render = useRef<HTMLCanvasElement>(null);
  const revision = useRef(0);
  const [loaded, setLoaded] = useState(false), [error, setError] = useState('');
  const [reference, setReference] = useState<number[]>([]), [sample, setSample] = useState<number[]>([]);
  const [scale, setScale] = useState(1);
  function apply(value: number) {
    balance(value);
    setScale(value);
    setSample([]);
    if (loaded && render.current) capture(render.current);
  }
  const ratio = (values: number[]) => values.length === 2 && values[1]! > .001 && values[0]! > values[1]!
    ? values[0]! / values[1]! : null;
  const a = ratio(reference), b = ratio(sample);
  return <details className="daylight-match"><summary>Fotoğrafla gün ışığını eşleştir</summary>
    <p>Aynı taş yüzeyin önce güneşli, sonra gölgeli kısmına her iki görüntüde dokun. Üçüncü dokunuş seçimi yeniler.</p>
    <label>Referans fotoğrafı <input type="file" accept="image/*" onChange={async event => {
      const file = event.target.files?.[0];
      if (!file) return;
      const ticket = ++revision.current;
      setLoaded(false); setError(''); setReference([]); setSample([]); setScale(1); balance(1);
      const url = URL.createObjectURL(file);
      try {
        const img = new Image(); img.src = url; await img.decode();
        if (ticket !== revision.current || !photo.current || !render.current) return;
        const factor = Math.min(1, 1024 / Math.max(img.width, img.height));
        photo.current.width = Math.max(1, Math.round(img.width * factor));
        photo.current.height = Math.max(1, Math.round(img.height * factor));
        photo.current.getContext('2d')!.drawImage(img, 0, 0, photo.current.width, photo.current.height);
        capture(render.current); setLoaded(true);
      } catch { if (ticket === revision.current) setError('Fotoğraf açılamadı. JPG veya PNG seç.'); }
      finally { URL.revokeObjectURL(url); }
    }} /></label>
    {error && <p role="alert">{error}</p>}
    <div hidden={!loaded}><div className="daylight-samples">
      {([['Fotoğraf', photo, reference, setReference], ['Sahne', render, sample, setSample]] as const).map(([label, ref, values, update]) =>
        <figure key={label}><figcaption>{label} · {values.length === 0 ? 'Güneşli alanı seç' : values.length === 1 ? 'Gölgeli alanı seç' : ratio(values) ? 'Kontrast ×' + ratio(values)!.toFixed(2) : 'Güneş ve gölgeyi tekrar seç'}</figcaption>
          <canvas ref={ref} onClick={event => { const value = luminance(event); update(values.length === 1 ? [...values, value] : [value]); }} />
        </figure>)}
    </div>
    <button type="button" onClick={() => apply(scale)}>Sahneyi yeniden yakala</button>
    <button type="button" disabled={!a || !b} onClick={() => {
      if (a && b) apply(Math.min(4, Math.max(.25, scale * (a - 1) / (b - 1))));
    }}>Kontrasta göre güneşi ayarla</button>
    <button type="button" disabled={scale === 1} onClick={() => apply(1)}>Başlangıç ışığına dön</button>
    <p>Güneş şiddeti ×{scale.toFixed(2)}. Ayardan sonra sahneyi tekrar örnekleyerek sonucu kontrol et.</p>
    </div>
  </details>;
}
