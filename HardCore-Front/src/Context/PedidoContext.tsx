import { createContext, useState, useContext, useCallback, useEffect, useMemo } from 'react';
import type { ReactNode } from 'react';
import type { ProdutoCarrinho } from './CarrinhoContext';
import { useAuth } from './AuthContext';

export type StatusEntrega =
  | 'Confirmado'
  | 'Reembolso pendente'
  | 'Em rota'
  | 'Entregue'
  | 'Cancelado';

export interface Pedido {
  id: string;
  idCliente?: number;
  itens: ProdutoCarrinho[];
  valorTotal: number;
  status: StatusEntrega;
  estadoBackend?: string;
  estadoPagamento?: string;
  urlPagamento?: string;
  abacatePayCheckoutId?: string;
  enderecoDestino?: string;
  motorista?: string;
  veiculo?: string;
  dataCriacao: Date;
}

interface PedidoBackendDTO {
  id: number;
  idCliente: number;
  valorCompra: number;
  dataCompra?: string;
  estado?: string;
  tipoPagamento?: string;
  estadoPagamento?: string;
  abacatePayCheckoutId?: string;
  urlPagamento?: string;
  idEntregador?: number | null;
}

interface PedidoContextData {
  pedidos: Pedido[];
  pedidoAtivo: Pedido | null;
  setPedidoAtivo: (pedido: Pedido | null) => void;
  criarPedido: (itens: ProdutoCarrinho[], valorTotal: number) => Promise<Pedido>;
  buscarPedidoBackend: (id: string) => Promise<Pedido | null>;
  cancelarPedido: (id: string, motivo?: string) => Promise<Pedido>;
  confirmarReembolso: (id: string, motivo?: string) => Promise<Pedido>;
  estornarPedido: (id: string, motivo: string) => Promise<Pedido>;
  atualizarEntrega: (id: string, motorista: string, veiculo: string, status: StatusEntrega) => void;
  obterPedido: (id: string) => Pedido | undefined;
}

const STORAGE_KEY = '@hardcore:pedido_ativo';
const PEDIDOS_LISTA_KEY = '@hardcore:pedidos_lista';
const ENDERECO_CHECKOUT_KEY = '@hardcore:endereco_checkout';

function mapearEstadoParaStatus(estado?: string): StatusEntrega {
  switch (estado) {
    case 'CANCELAMENTO_SOLICITADO':
      return 'Reembolso pendente';
    case 'A_CAMINHO':
      return 'Em rota';
    case 'ENTREGUE':
      return 'Entregue';
    case 'COMPRA_CANCELADA':
      return 'Cancelado';
    default:
      return 'Confirmado';
  }
}

const PedidoContext = createContext<PedidoContextData>({} as PedidoContextData);

export function PedidoProvider({ children }: { children: ReactNode }) {
  const { token, usuario } = useAuth();

  const isCliente = usuario?.perfil === 'CLIENTE';
  const clienteIdAtual = usuario?.usuarioId != null ? Number(usuario.usuarioId) : null;

  const [pedidos, setPedidos] = useState<Pedido[]>(() => {
    try {
      const salvos = localStorage.getItem(PEDIDOS_LISTA_KEY);
      if (!salvos) return [];
      return JSON.parse(salvos).map((p: any) => ({
        ...p,
        dataCriacao: p.dataCriacao ? new Date(p.dataCriacao) : new Date(),
      }));
    } catch {
      return [];
    }
  });

  const [pedidoAtivo, setPedidoAtivoState] = useState<Pedido | null>(() => {
    try {
      const salvo = sessionStorage.getItem(STORAGE_KEY);
      if (!salvo) return null;
      const parsed = JSON.parse(salvo);
      return {
        ...parsed,
        dataCriacao: parsed.dataCriacao ? new Date(parsed.dataCriacao) : new Date(),
      };
    } catch {
      return null;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(PEDIDOS_LISTA_KEY, JSON.stringify(pedidos));
    } catch {
    }
  }, [pedidos]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === PEDIDOS_LISTA_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue).map((p: any) => ({
            ...p,
            dataCriacao: p.dataCriacao ? new Date(p.dataCriacao) : new Date(),
          }));
          setPedidos(parsed);
        } catch {
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setPedidoAtivo = useCallback((pedido: Pedido | null) => {
    setPedidoAtivoState(pedido);
    try {
      if (pedido) {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(pedido));
      } else {
        sessionStorage.removeItem(STORAGE_KEY);
      }
    } catch {
    }
  }, []);

  useEffect(() => {
    if (!usuario) {
      setPedidoAtivo(null);
      return;
    }
    if (isCliente && clienteIdAtual !== null && pedidoAtivo && pedidoAtivo.idCliente !== clienteIdAtual) {
      setPedidoAtivo(null);
    }
  }, [usuario, isCliente, clienteIdAtual, pedidoAtivo, setPedidoAtivo]);

  useEffect(() => {
    if (pedidoAtivo) {
      setPedidos((prev) => [pedidoAtivo, ...prev.filter((p) => p.id !== pedidoAtivo.id)]);
    }
  }, [pedidoAtivo]);

  const pedidosVisiveis = useMemo(() => {
    if (isCliente && clienteIdAtual !== null) {
      return pedidos.filter((p) => p.idCliente === clienteIdAtual);
    }
    return pedidos;
  }, [pedidos, isCliente, clienteIdAtual]);

  const authHeaders = useCallback((): HeadersInit => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return headers;
  }, [token]);

  const atualizarPedidoLocalComDTO = useCallback(
    (dto: PedidoBackendDTO, idFallback?: string): Pedido => {
      let resultado: Pedido | null = null;

      setPedidos((prev) => {
        const existente =
          prev.find((p) => p.id === String(dto.id)) ||
          (idFallback ? prev.find((p) => p.id === idFallback) : undefined);

        resultado = {
          id: String(dto.id),
          idCliente: dto.idCliente ?? existente?.idCliente,
          itens: existente?.itens || [],
          valorTotal: dto.valorCompra ?? existente?.valorTotal ?? 0,
          status: mapearEstadoParaStatus(dto.estado),
          estadoBackend: dto.estado ?? existente?.estadoBackend,
          estadoPagamento: dto.estadoPagamento,
          urlPagamento: dto.urlPagamento ?? existente?.urlPagamento,
          abacatePayCheckoutId: dto.abacatePayCheckoutId ?? existente?.abacatePayCheckoutId,
          enderecoDestino:
            existente?.enderecoDestino ||
            localStorage.getItem(ENDERECO_CHECKOUT_KEY) ||
            undefined,
          motorista: existente?.motorista,
          veiculo: existente?.veiculo,
          dataCriacao: dto.dataCompra
            ? new Date(dto.dataCompra)
            : existente?.dataCriacao || new Date(),
        };

        return [resultado, ...prev.filter((p) => p.id !== resultado!.id)];
      });

      const pedidoFinal: Pedido = resultado ?? {
        id: String(dto.id),
        idCliente: dto.idCliente,
        itens: [],
        valorTotal: dto.valorCompra ?? 0,
        status: mapearEstadoParaStatus(dto.estado),
        estadoBackend: dto.estado,
        estadoPagamento: dto.estadoPagamento,
        urlPagamento: dto.urlPagamento,
        abacatePayCheckoutId: dto.abacatePayCheckoutId,
        dataCriacao: dto.dataCompra ? new Date(dto.dataCompra) : new Date(),
      };

      if (pedidoAtivo?.id === pedidoFinal.id) {
        setPedidoAtivo(pedidoFinal);
      }

      return pedidoFinal;
    },
    [pedidoAtivo, setPedidoAtivo]
  );

  const criarPedido = async (itens: ProdutoCarrinho[], valorTotal: number): Promise<Pedido> => {
    const idCliente = Number((usuario as any)?.id ?? (usuario as any)?.usuarioId);
    if (!idCliente || Number.isNaN(idCliente)) {
      throw new Error('Faça login antes de finalizar o pedido.');
    }

    const resPedido = await fetch('/api/pedidos/pedidos/criar', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        idCliente,
        valorCompra: Number(valorTotal.toFixed(2)),
        tipoPagamento: 'PIX',
      }),
    });

    if (!resPedido.ok) {
      const errText = await resPedido.text();
      throw new Error(errText || `Erro ao criar pedido (${resPedido.status}).`);
    }

    const pedidoCriado: PedidoBackendDTO = await resPedido.json();

    await Promise.all(
      itens.map((item) =>
        fetch('/api/pedidos/itens-pedido/salvar', {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({
            idPedido: pedidoCriado.id,
            idProduto: Number(item.id),
            quantidade: item.quantidade,
            precoUnitario: Number(item.precoNumero.toFixed(2)),
          }),
        })
      )
    );

    const resCheckout = await fetch('/api/pedidos/pagamentos/checkout', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        pedidoId: pedidoCriado.id,
        itens: itens.map((item) => ({
          id: String(item.id),
          quantity: item.quantidade,
        })),
      }),
    });

    if (!resCheckout.ok) {
      const errCheckout = await resCheckout.text();
      throw new Error(errCheckout || 'Pedido criado, mas falhou ao gerar o Pix na AbacatePay.');
    }

    const dadosFinais: PedidoBackendDTO = await resCheckout.json();
    const enderecoSalvo = localStorage.getItem(ENDERECO_CHECKOUT_KEY) || undefined;

    const novoPedido: Pedido = {
      id: String(dadosFinais.id),
      idCliente: dadosFinais.idCliente ?? idCliente,
      itens,
      valorTotal: dadosFinais.valorCompra ?? valorTotal,
      status: mapearEstadoParaStatus(dadosFinais.estado),
      estadoBackend: dadosFinais.estado,
      estadoPagamento: dadosFinais.estadoPagamento,
      urlPagamento: dadosFinais.urlPagamento,
      abacatePayCheckoutId: dadosFinais.abacatePayCheckoutId,
      enderecoDestino: enderecoSalvo,
      dataCriacao: dadosFinais.dataCompra ? new Date(dadosFinais.dataCompra) : new Date(),
    };

    setPedidoAtivo(novoPedido);
    setPedidos((prev) => [novoPedido, ...prev.filter((p) => p.id !== novoPedido.id)]);
    return novoPedido;
  };

  const buscarPedidoBackend = useCallback(
    async (id: string): Promise<Pedido | null> => {
      try {
        const res = await fetch(`/api/pedidos/pedidos/${id}`, {
          headers: authHeaders(),
        });
        if (!res.ok) return null;

        const dto: PedidoBackendDTO = await res.json();
        if (isCliente && clienteIdAtual !== null && dto.idCliente !== clienteIdAtual) {
          return null;
        }
        return atualizarPedidoLocalComDTO(dto, id);
      } catch (err) {
        console.error('Erro ao consultar pedido:', err);
        return null;
      }
    },
    [authHeaders, atualizarPedidoLocalComDTO, isCliente, clienteIdAtual]
  );

  const cancelarPedido = useCallback(
    async (id: string, motivo?: string): Promise<Pedido> => {
      const query = motivo && motivo.trim() ? `?motivo=${encodeURIComponent(motivo.trim())}` : '';
      const res = await fetch(`/api/pedidos/pedidos/${id}/cancelar${query}`, {
        method: 'PATCH',
        headers: authHeaders(),
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(errText || `Erro ao cancelar pedido (${res.status}).`);
      }

      const dto: PedidoBackendDTO = await res.json();
      return atualizarPedidoLocalComDTO(dto, id);
    },
    [authHeaders, atualizarPedidoLocalComDTO]
  );

  const confirmarReembolso = useCallback(
    async (id: string, motivo?: string): Promise<Pedido> => {
      const query = motivo && motivo.trim() ? `?motivo=${encodeURIComponent(motivo.trim())}` : '';
      const res = await fetch(`/api/pedidos/pedidos/${id}/confirmar-reembolso${query}`, {
        method: 'POST',
        headers: authHeaders(),
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(errText || `Erro ao confirmar reembolso (${res.status}).`);
      }

      const dto: PedidoBackendDTO = await res.json();
      return atualizarPedidoLocalComDTO(dto, id);
    },
    [authHeaders, atualizarPedidoLocalComDTO]
  );

  const estornarPedido = useCallback(
    async (id: string, motivo: string): Promise<Pedido> => {
      const res = await fetch(
        `/api/pedidos/pagamentos/pedido/${id}/estornar?motivo=${encodeURIComponent(motivo)}`,
        {
          method: 'POST',
          headers: authHeaders(),
        }
      );

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(errText || `Erro ao estornar pagamento (${res.status}).`);
      }

      const dto: PedidoBackendDTO = await res.json();
      return atualizarPedidoLocalComDTO(dto, id);
    },
    [authHeaders, atualizarPedidoLocalComDTO]
  );

  const atualizarEntrega = (id: string, motorista: string, veiculo: string, status: StatusEntrega) => {
    setPedidos((prev) =>
      prev.map((p) => (p.id === id ? { ...p, motorista, veiculo, status } : p))
    );
  };

  const obterPedido = (id: string) => {
    return (
      pedidosVisiveis.find((p) => p.id === id) ||
      (pedidoAtivo?.id === id ? pedidoAtivo : undefined)
    );
  };

  return (
    <PedidoContext.Provider
      value={{
        pedidos: pedidosVisiveis,
        pedidoAtivo,
        setPedidoAtivo,
        criarPedido,
        buscarPedidoBackend,
        cancelarPedido,
        confirmarReembolso,
        estornarPedido,
        atualizarEntrega,
        obterPedido,
      }}
    >
      {children}
    </PedidoContext.Provider>
  );
}

export const usePedidos = () => useContext(PedidoContext);