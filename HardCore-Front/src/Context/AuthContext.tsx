import { createContext, useContext, useState, type ReactNode } from "react";

export type PerfilFront = "CLIENTE" | "ENTREGADOR" | "GERENCIADOR" | "ADMINISTRADOR";

export interface UsuarioLogado {
  usuarioId: number;
  email: string;
  perfilRaw: string;
  perfil: PerfilFront | string;
  endereco?: string;
}

export interface CadastroPayload {
  nome: string;
  email: string;
  senha: string;
  contaBancaria: string;
  pix: string;
  endereco: string;
  dataNascimento?: string | null;
}

interface AuthContextType {
  token: string | null;
  usuario: UsuarioLogado | null;
  isAuthenticated: boolean;
  login: (email: string, senha: string) => Promise<void>;
  cadastrar: (dados: CadastroPayload) => Promise<void>;
  logout: () => void;
}

const ENDERECO_POR_EMAIL_KEY = "@hardcore:enderecos_usuarios";

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

function lerEnderecoPorEmail(email?: string | null): string | undefined {
  if (!email) return undefined;
  try {
    const raw = localStorage.getItem(ENDERECO_POR_EMAIL_KEY);
    if (!raw) return undefined;
    const mapa = JSON.parse(raw) as Record<string, string>;
    return mapa[email.trim().toLowerCase()];
  } catch {
    return undefined;
  }
}

function salvarEnderecoPorEmail(email: string, endereco: string): void {
  if (!email.trim() || !endereco.trim()) return;
  try {
    const raw = localStorage.getItem(ENDERECO_POR_EMAIL_KEY);
    const mapa = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    mapa[email.trim().toLowerCase()] = endereco.trim();
    localStorage.setItem(ENDERECO_POR_EMAIL_KEY, JSON.stringify(mapa));
  } catch {
    // ignora erro de storage
  }
}

export function mapearPerfilBackParaFront(perfilBack?: string | null): string {
  if (!perfilBack) return "";
  const limpo = perfilBack.trim().toUpperCase().replace(/^ROLE_/, "");

  if (limpo === "ADMIN" || limpo === "ADMNISTRADOR" || limpo === "ADMINISTRADOR") {
    return "ADMINISTRADOR";
  }
  if (limpo === "GERENTE" || limpo === "GERENCIADOR") {
    return "GERENCIADOR";
  }
  if (limpo === "ENTREGADOR") {
    return "ENTREGADOR";
  }
  if (limpo === "CLIENTE") {
    return "CLIENTE";
  }
  return limpo;
}

function decodificarToken(token: string): UsuarioLogado | null {
  try {
    const payloadBase64 = token.split(".")[1];
    const payloadJson = atob(payloadBase64.replace(/-/g, "+").replace(/_/g, "/"));
    const payload = JSON.parse(payloadJson);
    const perfilRaw = String(payload.perfil ?? "");
    const email = String(payload.sub ?? "");

    return {
      usuarioId: payload.usuarioId ?? payload.adminId,
      email,
      perfilRaw,
      perfil: mapearPerfilBackParaFront(perfilRaw),
      endereco: payload.endereco ?? lerEnderecoPorEmail(email),
    };
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => {
    return localStorage.getItem("hardcore_token");
  });

  const [usuario, setUsuario] = useState<UsuarioLogado | null>(() => {
    const savedToken = localStorage.getItem("hardcore_token");
    return savedToken ? decodificarToken(savedToken) : null;
  });

  const login = async (email: string, senha: string) => {
    let response = await fetch("/api/usuarios/usuarios/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, senha }),
    });

    if (!response.ok) {
      response = await fetch("/api/usuarios/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, senha }),
      });
    }

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(errorText || "E-mail ou senha inválidos.");
    }

    const data: { token: string } = await response.json();
    localStorage.setItem("hardcore_token", data.token);
    setToken(data.token);
    setUsuario(decodificarToken(data.token));
  };

  const cadastrar = async (dados: CadastroPayload) => {
    const response = await fetch("/api/usuarios/usuarios/cadastro", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dados),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(errorText || "Erro ao criar conta. Verifique os dados.");
    }

    salvarEnderecoPorEmail(dados.email, dados.endereco);
  };

  const logout = () => {
    localStorage.removeItem("hardcore_token");
    setToken(null);
    setUsuario(null);
  };

  return (
    <AuthContext.Provider
      value={{
        token,
        usuario,
        isAuthenticated: !!token,
        login,
        cadastrar,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}