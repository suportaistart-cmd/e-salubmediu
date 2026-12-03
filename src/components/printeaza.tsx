"use client";
export function Printeaza({ text = "Printează / salvează PDF" }: { text?: string }) {
  return (
    <button onClick={() => window.print()} className="nu-printa rounded-lg bg-green-800 px-4 py-2 text-sm font-medium text-white">
      {text}
    </button>
  );
}
