import React from "react";

/**
 * "Ordenar por" para o celular, onde o cabeçalho da tabela fica escondido (só aparece ≤ 600px).
 * colunas: [{ campo, label }]
 */
export default function OrdenarMobile({ colunas, ordenacao, onDefinir }) {
  const campo = ordenacao.campo ?? colunas[0].campo;
  const direcao = ordenacao.direcao ?? "desc";
  const inverter = direcao === "desc" ? "asc" : "desc";

  return (
    <div className="ordenar-mobile">
      <label htmlFor="ordenar-mobile-campo" className="sr-only">Ordenar por</label>
      <select
        id="ordenar-mobile-campo"
        className="input-base"
        value={campo}
        onChange={(e) => onDefinir(e.target.value, direcao)}
      >
        {colunas.map((c) => (
          <option key={c.campo} value={c.campo}>Ordenar por: {c.label}</option>
        ))}
      </select>
      <button
        type="button"
        className="botao botao-secundario"
        onClick={() => onDefinir(campo, inverter)}
        aria-label={direcao === "desc" ? "Ordem decrescente. Tocar para crescente" : "Ordem crescente. Tocar para decrescente"}
      >
        {direcao === "desc" ? "↓" : "↑"}
      </button>
    </div>
  );
}
