import React, { useEffect, useState, useSyncExternalStore } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../lib/AuthContext";
import { persistencia } from "../lib/storage";

// `curto` = rótulo na barra inferior do celular; itens com `curto` aparecem nela, o resto vai em "Mais".
const ITENS = [
  { to: "/", label: "Dashboard", curto: "Início", icone: IconeDashboard },
  { to: "/cotacoes", label: "Cotações", curto: "Cotações", icone: IconeCotacoes },
  { to: "/meta-classes", label: "Metas por classe", icone: IconeMetaClasses },
  { to: "/meta-ativos", label: "Metas por ativo", icone: IconeMetaAtivos },
  { to: "/posicao-atual", label: "Posição Atual", icone: IconePosicao },
  { to: "/renda-fixa", label: "Renda Fixa", icone: IconeRendaFixa },
  { to: "/rebalanceamento", label: "Rebalanceamento", curto: "Rebalancear", icone: IconeRebalanceamento },
  { to: "/proventos", label: "Proventos", icone: IconeProventos },
  { to: "/historico", label: "Histórico", icone: IconeHistorico },
  { to: "/projecao", label: "Projeção", curto: "Projeção", icone: IconeProjecao },
  { to: "/relatorio", label: "Relatório", icone: IconeRelatorio },
];
const PRINCIPAIS = ITENS.filter((i) => i.curto);
const SECUNDARIOS = ITENS.filter((i) => !i.curto);

const classeLink = (base) => ({ isActive }) => `${base}${isActive ? ` ${base}--active` : ""}`;

function useStatusSessao() {
  const { usuario, sair } = useAuth();
  const status = useSyncExternalStore(persistencia.assinar, persistencia.status);
  const textoRodape = status.erro
    ? status.erro
    : status.modo === "nuvem"
      ? status.salvando ? "Salvando na nuvem…" : "Sincronizado na nuvem"
      : "Dados salvos neste dispositivo";
  return { usuario, sair, status, textoRodape };
}

export default function Sidebar() {
  return (
    <>
      <SidebarDesktop />
      <BarraSuperior />
      <BarraInferior />
    </>
  );
}

/* Celular/tablet (≤ 900px): marca + alerta de sincronização. O texto do erro fica no "Mais". */
function BarraSuperior() {
  const { status } = useStatusSessao();
  return (
    <header className="topbar">
      <div className="sidebar-brand-mark" aria-hidden="true">CH</div>
      <span className="sidebar-brand-title">Carteira Holder</span>
      {status.erro && (
        <span className="topbar-alerta" role="img" aria-label="Erro de sincronização" title={status.erro}>⚠</span>
      )}
    </header>
  );
}

function BarraInferior() {
  const { usuario, sair, status, textoRodape } = useStatusSessao();
  const [maisAberto, setMaisAberto] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => setMaisAberto(false), [pathname]);
  useEffect(() => {
    if (!maisAberto) return undefined;
    const fecharNoEsc = (e) => e.key === "Escape" && setMaisAberto(false);
    window.addEventListener("keydown", fecharNoEsc);
    return () => window.removeEventListener("keydown", fecharNoEsc);
  }, [maisAberto]);

  const maisAtivo = maisAberto || SECUNDARIOS.some((i) => i.to === pathname);

  return (
    <>
      <nav className="bottom-nav" aria-label="Navegação principal">
        {PRINCIPAIS.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.to === "/"} className={classeLink("bottom-nav-link")}>
            <item.icone />
            <span>{item.curto}</span>
          </NavLink>
        ))}
        <button
          type="button"
          className={`bottom-nav-link${maisAtivo ? " bottom-nav-link--active" : ""}${status.erro ? " bottom-nav-link--alerta" : ""}`}
          aria-expanded={maisAberto}
          aria-controls="menu-mais"
          onClick={() => setMaisAberto((v) => !v)}
        >
          <IconeMais />
          <span>Mais</span>
        </button>
      </nav>

      {/* Só existe no DOM quando aberto: não duplica links, "Sair" nem o status para os testes */}
      {maisAberto && (
        <div className="mais-overlay" onClick={() => setMaisAberto(false)}>
          <div id="menu-mais" className="mais-folha" onClick={(e) => e.stopPropagation()}>
            <nav aria-label="Mais telas">
              {SECUNDARIOS.map((item) => (
                <NavLink key={item.to} to={item.to} className={classeLink("sidebar-link")}>
                  <item.icone />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </nav>
            {usuario && (
              <div className="sidebar-sessao">
                <span className="sidebar-sessao-usuario">{usuario}</span>
                <button type="button" className="botao botao-ghost sidebar-sessao-sair" onClick={sair}>
                  Sair
                </button>
              </div>
            )}
            <div className={`sidebar-footer${status.erro ? " sidebar-footer--erro" : ""}`} role="status">
              <span className="sidebar-footer-dot" />
              {textoRodape}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function SidebarDesktop() {
  const { usuario, sair, status, textoRodape } = useStatusSessao();
  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="sidebar-brand-mark">CH</div>
        <div className="sidebar-brand-text">
          <span className="sidebar-brand-title">Carteira</span>
          <span className="sidebar-brand-subtitle">Holder</span>
        </div>
      </div>

      <nav className="sidebar-nav" aria-label="Navegação">
        {ITENS.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.to === "/"} className={classeLink("sidebar-link")}>
            <item.icone />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      {usuario && (
        <div className="sidebar-sessao">
          <span className="sidebar-sessao-usuario" title="Usuário conectado">{usuario}</span>
          <button type="button" className="botao botao-ghost sidebar-sessao-sair" onClick={sair}>
            Sair
          </button>
        </div>
      )}

      <div className={`sidebar-footer${status.erro ? " sidebar-footer--erro" : ""}`} role="status">
        <span className="sidebar-footer-dot" />
        {textoRodape}
      </div>
    </aside>
  );
}

/* Ícones inline (sem dependência externa, traço único de 1.6px, 18x18) */
function IconeDashboard() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="6" height="7" rx="1.3" stroke="currentColor" strokeWidth="1.5" />
      <rect x="10" y="2" width="6" height="4" rx="1.3" stroke="currentColor" strokeWidth="1.5" />
      <rect x="10" y="8" width="6" height="8" rx="1.3" stroke="currentColor" strokeWidth="1.5" />
      <rect x="2" y="11" width="6" height="5" rx="1.3" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}
function IconeCotacoes() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <path d="M2.5 13.5L7 9l3 3 5.5-6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12.5 6h3v3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function IconeMetaClasses() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <circle cx="9" cy="9" r="6.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M9 2.5A6.5 6.5 0 0 1 15.5 9H9V2.5z" fill="currentColor" opacity="0.5" />
    </svg>
  );
}
function IconeMetaAtivos() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <path d="M9 1.5l1.9 4 4.4.6-3.2 3.1.8 4.3L9 11.4l-3.9 2.1.8-4.3-3.2-3.1 4.4-.6L9 1.5z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}
function IconePosicao() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <rect x="2" y="3" width="14" height="12" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M2 7h14" stroke="currentColor" strokeWidth="1.5" />
      <path d="M5.5 10.5h3M5.5 12.5h2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}
function IconeRebalanceamento() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <path d="M4 6h7.5M4 6L6.2 3.8M4 6l2.2 2.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M14 12H6.5M14 12l-2.2 2.2M14 12l-2.2-2.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function IconeProventos() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <circle cx="9" cy="9" r="6.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M9 5v2.2M9 10.8V13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M11 7.3c0-.9-.9-1.6-2-1.6s-2 .6-2 1.5c0 .9.9 1.2 2 1.4 1.1.2 2 .6 2 1.5S10.1 11.6 9 11.6s-2-.7-2-1.6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

function IconeHistorico() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <circle cx="9" cy="9" r="6.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M9 5.5V9l2.5 2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function IconeProjecao() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <path d="M2.5 15.5h13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <rect x="3.5" y="11" width="2.6" height="4.5" rx="0.6" stroke="currentColor" strokeWidth="1.3" />
      <rect x="7.7" y="8" width="2.6" height="7.5" rx="0.6" stroke="currentColor" strokeWidth="1.3" />
      <rect x="11.9" y="4" width="2.6" height="11.5" rx="0.6" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}
function IconeRendaFixa() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <path d="M2.5 7.5L9 3l6.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4.5 8v5M9 8v5M13.5 8v5M2.5 15h13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
function IconeRelatorio() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <path d="M4 2h7l3 3v11H4V2z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M7 9.5h4M7 12.5h4M7 6.5h2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}
function IconeMais() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <circle cx="4" cy="9" r="1.4" fill="currentColor" />
      <circle cx="9" cy="9" r="1.4" fill="currentColor" />
      <circle cx="14" cy="9" r="1.4" fill="currentColor" />
    </svg>
  );
}
