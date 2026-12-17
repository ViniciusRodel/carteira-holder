import React, { useEffect, useState } from "react";
import { HashRouter, Routes, Route } from "react-router-dom";
import Sidebar from "./components/Sidebar";
import Dashboard from "./pages/Dashboard";
import Cotacoes from "./pages/Cotacoes";
import MetaClasses from "./pages/MetaClasses";
import MetaAtivos from "./pages/MetaAtivos";
import PosicaoAtual from "./pages/PosicaoAtual";
import Rebalanceamento from "./pages/Rebalanceamento";
import Proventos from "./pages/Proventos";
import Historico from "./pages/Historico";
import Projecao from "./pages/Projecao";
import Relatorio from "./pages/Relatorio";
import RendaFixa from "./pages/RendaFixa";
import Login from "./pages/Login";
import { CarteiraProvider } from "./lib/CarteiraContext";
import { AuthProvider, useAuth } from "./lib/AuthContext";
import { conectarCarteira } from "./lib/nuvem/conectarCarteira";

/**
 * HashRouter (em vez de BrowserRouter) é a escolha certa aqui: o app roda
 * tanto dentro de uma janela Tauri (protocolo tauri://) quanto num navegador
 * comum (GitHub Pages) — HashRouter funciona em ambos sem configuração de
 * servidor adicional.
 */
export default function App() {
  return (
    <AuthProvider>
      <Portao />
    </AuthProvider>
  );
}

/**
 * Modo local (sem Supabase): abre direto. Modo nuvem: exige login e só monta o
 * CarteiraProvider depois de carregar a carteira do banco — nenhum dado é
 * lido e nenhuma API de cotação é chamada antes disso.
 */
function Portao() {
  const { modo, carregando, sessao } = useAuth();
  if (modo === "local") return <AreaApp />;
  if (carregando) return <TelaAviso texto="Verificando sessão…" />;
  if (!sessao) return <Login />;
  return <CarteiraNaNuvem key={sessao.user.id} userId={sessao.user.id} />;
}

function CarteiraNaNuvem({ userId }) {
  const { cliente, sair } = useAuth();
  const [estado, setEstado] = useState({ pronto: false, erro: null });
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let ativo = true;
    let conexao = null;
    setEstado({ pronto: false, erro: null });
    conectarCarteira(cliente, userId)
      .then((c) => {
        if (!ativo) return c.desconectar();
        conexao = c;
        setEstado({ pronto: true, erro: null });
      })
      .catch((e) => ativo && setEstado({ pronto: false, erro: e?.message ?? "erro desconhecido" }));
    return () => {
      ativo = false;
      conexao?.desconectar();
    };
  }, [cliente, userId, tentativa]);

  if (estado.erro) {
    return (
      <TelaAviso texto={`Não foi possível carregar sua carteira (${estado.erro}).`}>
        <button type="button" className="botao botao-primario" onClick={() => setTentativa((n) => n + 1)}>
          Tentar de novo
        </button>
        <button type="button" className="botao botao-ghost" onClick={sair}>
          Sair
        </button>
      </TelaAviso>
    );
  }
  if (!estado.pronto) return <TelaAviso texto="Carregando sua carteira…" />;
  return <AreaApp />;
}

function TelaAviso({ texto, children }) {
  return (
    <main className="tela-aviso" role="status">
      <p>{texto}</p>
      {children && <div className="tela-aviso-acoes">{children}</div>}
    </main>
  );
}

function AreaApp() {
  return (
    <CarteiraProvider>
      <HashRouter>
        <div className="app-shell">
          <Sidebar />
          <main className="content-area">
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/cotacoes" element={<Cotacoes />} />
              <Route path="/meta-classes" element={<MetaClasses />} />
              <Route path="/meta-ativos" element={<MetaAtivos />} />
              <Route path="/posicao-atual" element={<PosicaoAtual />} />
              <Route path="/rebalanceamento" element={<Rebalanceamento />} />
              <Route path="/proventos" element={<Proventos />} />
              <Route path="/historico" element={<Historico />} />
              <Route path="/projecao" element={<Projecao />} />
              <Route path="/relatorio" element={<Relatorio />} />
              <Route path="/renda-fixa" element={<RendaFixa />} />
            </Routes>
          </main>
        </div>
      </HashRouter>
    </CarteiraProvider>
  );
}
