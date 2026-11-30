import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';

/** Simple pointer-based drawing pad that exports a transparent PNG. */
const SignaturePad = forwardRef(function SignaturePad({ onChange }, ref) {
  const canvas = useRef(null);
  const drawing = useRef(false);
  const last = useRef(null);
  const [empty, setEmpty] = useState(true);

  useEffect(() => {
    const c = canvas.current;
    const ratio = window.devicePixelRatio || 1;
    c.width = c.offsetWidth * ratio;
    c.height = c.offsetHeight * ratio;
    const ctx = c.getContext('2d');
    ctx.scale(ratio, ratio);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#122a6e';
    ctx.lineWidth = 2.4;
  }, []);

  const pos = (e) => {
    const r = canvas.current.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const down = (e) => {
    drawing.current = true;
    last.current = pos(e);
    canvas.current.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    if (!drawing.current) return;
    const p = pos(e);
    const ctx = canvas.current.getContext('2d');
    ctx.beginPath();
    ctx.moveTo(last.current.x, last.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last.current = p;
    if (empty) { setEmpty(false); onChange?.(false); }
  };
  const up = () => { drawing.current = false; };

  useImperativeHandle(ref, () => ({
    clear() {
      const c = canvas.current;
      c.getContext('2d').clearRect(0, 0, c.width, c.height);
      setEmpty(true);
      onChange?.(true);
    },
    isEmpty: () => empty,
    toDataURL: () => canvas.current.toDataURL('image/png'),
  }));

  return (
    <div className="relative rounded-xl border-2 border-dashed border-slate-300 bg-white">
      <canvas ref={canvas} className="h-44 w-full touch-none cursor-crosshair rounded-xl" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up} />
      <div className="pointer-events-none absolute inset-x-8 bottom-10 border-b border-slate-200" />
    </div>
  );
});

export default SignaturePad;
