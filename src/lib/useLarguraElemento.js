import { useEffect, useRef, useState } from "react";

/**
 * Largura real (px) do elemento em `ref`. Os gráficos SVG usam isso para se
 * desenhar 1:1 no celular: cabem na tela sem rolagem lateral e o texto não encolhe.
 * Sem ResizeObserver (jsdom nos testes), fica no valor inicial.
 */
export function useLarguraElemento(inicial) {
  const ref = useRef(null);
  const [largura, setLargura] = useState(inicial);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const obs = new ResizeObserver(([entrada]) => {
      const w = Math.round(entrada.contentRect.width);
      if (w > 0) setLargura(w);
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return [ref, largura];
}
