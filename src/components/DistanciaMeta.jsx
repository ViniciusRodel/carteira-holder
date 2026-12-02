import React from "react";
import { corDaClasse } from "../lib/coresClasse";
import { formatarMoeda } from "../lib/formato";

/**
 * Quanto falta (ou sobra) em R$ para cada classe chegar à meta, sobre o total investido hoje.
 * Ordenado do maior déficit para o maior excesso; só a classe que mais precisa de aporte usa o acento.
 */
export default function DistanciaMeta({ resumoClasses, total }) {
  const linhas = resumoClasses
    .map((r) => ({ classe: r.classe, falta: r.pctMeta * total - r.valorAtual }))
    .sort((a, b) => b.falta - a.falta);
  const maior = Math.max(...linhas.map((l) => Math.abs(l.falta)), 1);
  const lider = linhas[0]?.falta > 0.5 ? linhas[0].classe : null;

  return (
    <section className="grafico-barras-wrap distancia-meta" aria-labelledby="distancia-meta-titulo">
      <p className="grafico-titulo" id="distancia-meta-titulo">Onde falta mais</p>
      <ol className="distancia-meta-lista">
        {linhas.map((l) => {
          const emDia = Math.abs(l.falta) < 0.5;
          const texto = emDia ? "Na meta" : l.falta > 0 ? `Faltam ${formatarMoeda(l.falta)}` : `${formatarMoeda(-l.falta)} acima`;
          return (
            <li key={l.classe} className={`distancia-meta-item${l.classe === lider ? " distancia-meta-item--lider" : ""}`}>
              <span className="distancia-meta-nome">
                <i className="grafico-legenda-bolinha" style={{ background: corDaClasse(l.classe) }} aria-hidden="true" />
                {l.classe}
              </span>
              <span className={`distancia-meta-valor num${l.falta < -0.5 ? " distancia-meta-valor--acima" : ""}`}>{texto}</span>
              <span className="distancia-meta-trilho" aria-hidden="true">
                <span className="distancia-meta-barra" style={{ width: `${(Math.abs(l.falta) / maior) * 100}%` }} />
              </span>
            </li>
          );
        })}
      </ol>
      <p className="distancia-meta-nota">Sobre o total investido hoje, de {formatarMoeda(total)}</p>
    </section>
  );
}
