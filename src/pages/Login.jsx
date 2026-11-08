import React, { useState } from "react";
import { useAuth } from "../lib/AuthContext";

export default function Login() {
  const { entrar } = useAuth();
  const [usuario, setUsuario] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [verificando, setVerificando] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (verificando) return;
    if (!usuario.trim() || !senha) {
      setErro("Informe usuário e senha.");
      return;
    }
    setVerificando(true);
    setErro("");
    const resultado = await entrar(usuario, senha);
    if (!resultado.ok) {
      setErro(resultado.erro);
      setSenha("");
      setVerificando(false);
    }
    // Em caso de sucesso o componente é desmontado (App troca para a área logada).
  }

  return (
    <main className="login-tela">
      <section className="login-painel" aria-labelledby="login-titulo">
        <div className="login-marca">
          <div className="sidebar-brand-mark">CH</div>
          <div className="sidebar-brand-text">
            <span className="sidebar-brand-title">Carteira</span>
            <span className="sidebar-brand-subtitle">Holder</span>
          </div>
        </div>

        <h1 id="login-titulo" className="login-titulo">Entrar</h1>
        <p className="login-subtitulo">Acesse sua carteira para continuar.</p>

        <form className="login-form" onSubmit={handleSubmit} noValidate>
          <div className="campo-form">
            <label htmlFor="login-usuario">Usuário</label>
            <input
              id="login-usuario"
              className="input-base login-input"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
              value={usuario}
              onChange={(e) => setUsuario(e.target.value)}
              disabled={verificando}
            />
          </div>

          <div className="campo-form">
            <label htmlFor="login-senha">Senha</label>
            <input
              id="login-senha"
              className="input-base login-input"
              type="password"
              autoComplete="current-password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              disabled={verificando}
            />
          </div>

          <p className="login-erro" role="alert" aria-live="assertive">
            {erro}
          </p>

          <button type="submit" className="botao botao-primario login-botao" disabled={verificando}>
            {verificando ? "Verificando…" : "Entrar"}
          </button>
        </form>
      </section>
    </main>
  );
}
