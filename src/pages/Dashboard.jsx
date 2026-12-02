import React, { useState } from "react";
import { useCarteira } from "../lib/CarteiraContext";
import CardClasse from "../components/CardClasse";
import GraficoBarras from "../components/GraficoBarras";
import DistanciaMeta from "../components/DistanciaMeta";
import { formatarMoeda } from "../lib/formato";

export default function Dashboard() {
  const { resumoClasses, total, resetarParaExemplo } = useCarteira();
  const [confirmando, setConfirmando] = useState(false);

  function handleRedefinir() {
    if (!confirmando) {
      setConfirmando(true);
      return;
    }
    resetarParaExemplo();
    setConfirmando(false);
  }

  return (
    <div>
      <header className="page-header">
        <h1 className="page-title">Dashboard</h1>
        <p className="page-subtitle">Quanto você tem em cada classe e quanto falta para a meta</p>
      </header>

      <div className="kpi-linha">
        <div>
          <div className="kpi-bloco-label">Valor total investido</div>
          <div className="kpi-bloco-valor num">{formatarMoeda(total)}</div>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 10 }}>
          {confirmando && (
            <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>
              Isso vai substituir todos os seus dados pela carteira de exemplo. Confirma?
            </span>
          )}
          <button
            className={`botao ${confirmando ? "botao-perigo-solid" : "botao-ghost"}`}
            onClick={handleRedefinir}
            onBlur={() => setTimeout(() => setConfirmando(false), 200)}
          >
            {confirmando ? "Substituir meus dados" : "Carregar carteira de exemplo"}
          </button>
        </div>
      </div>

      <div className="cards-grid">
        {resumoClasses.map((r) => (
          <CardClasse key={r.classe} {...r} />
        ))}
      </div>

      <div className="graficos-grid">
        <GraficoBarras dados={resumoClasses} titulo="Peso de cada classe hoje e a meta" />
        <DistanciaMeta resumoClasses={resumoClasses} total={total} />
      </div>
    </div>
  );
}
