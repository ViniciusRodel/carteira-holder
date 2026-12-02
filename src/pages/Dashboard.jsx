import React, { useEffect, useState } from "react";
import { useCarteira } from "../lib/CarteiraContext";
import CardClasse from "../components/CardClasse";
import GraficoBarras from "../components/GraficoBarras";
import DistanciaMeta from "../components/DistanciaMeta";
import EvolucaoPatrimonio from "../components/EvolucaoPatrimonio";
import { formatarMoeda, formatarPontos } from "../lib/formato";

export default function Dashboard() {
  const { resumoClasses, total, resetarParaExemplo, parametros, snapshots, registrarSnapshotDoDia, indices } = useCarteira();
  useEffect(() => registrarSnapshotDoDia(), [registrarSnapshotDoDia, total]);
  const foraDaBanda = resumoClasses.filter((r) => Math.abs(r.pctAtual - r.pctMeta) > parametros.bandaPp / 100);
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

      {total > 0 && foraDaBanda.length > 0 && (
        <p className="dashboard-alerta" role="status">
          Fora da banda de ±{parametros.bandaPp} p.p.:{" "}
          {foraDaBanda.map((r) => `${r.classe} (${formatarPontos(r.pctAtual - r.pctMeta, 1)})`).join(", ")}
        </p>
      )}

      <div className="cards-grid">
        {resumoClasses.map((r) => (
          <CardClasse key={r.classe} {...r} />
        ))}
      </div>

      <div className="graficos-grid">
        <GraficoBarras dados={resumoClasses} titulo="Peso de cada classe hoje e a meta" />
        <DistanciaMeta resumoClasses={resumoClasses} total={total} />
      </div>

      <div style={{ marginTop: 16 }}>
        <EvolucaoPatrimonio snapshots={snapshots} cdiCache={indices.cdi} />
      </div>
    </div>
  );
}
