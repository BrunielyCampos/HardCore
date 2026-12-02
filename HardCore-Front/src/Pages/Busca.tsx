import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import HeaderSimples from '../Componentes/HeaderSimples/HeaderSimples';
import Footer from '../Componentes/Footer/FooterPagamento';
import { useProdutos } from '../Context/ProdutoContext';

export default function Busca() {
  const [searchParams] = useSearchParams();
  const termo = (searchParams.get('q') ?? '').trim();
  const { produtos, carregando } = useProdutos();

  const resultados = useMemo(() => {
    if (!termo) return [];
    const termoNormalizado = termo.toLowerCase();
    return produtos.filter((p) => p.nome.toLowerCase().includes(termoNormalizado));
  }, [produtos, termo]);

  return (
    <div
      className="relative flex min-h-screen w-full flex-col overflow-x-hidden bg-black font-['Inter'] text-white"
      style={{ backgroundImage: 'linear-gradient(180deg, rgba(158, 158, 158, 0.3) 0%, rgba(7, 7, 7, 0.3) 100%)' }}
    >
      <HeaderSimples />

      <main className="mx-auto flex w-full max-w-[1300px] flex-1 flex-col gap-8 px-8 pb-20 pt-[180px]">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#2A0A0A] pb-6">
          <div>
            <span className="text-[12px] font-bold tracking-widest text-[#FFB26B]">
              RESULTADOS DA BUSCA
            </span>
            <h1 className="mt-1 font-['Iosevka_Charon'] text-[40px] font-normal leading-none text-white">
              {termo ? `"${termo}"` : 'Buscar produtos'}
            </h1>
          </div>
          <span className="text-[14px] text-white/60">
            {resultados.length} {resultados.length === 1 ? 'produto encontrado' : 'produtos encontrados'}
          </span>
        </div>

        {carregando ? (
          <div className="flex flex-1 items-center justify-center py-20">
            <p className="text-xl italic text-white/70">Carregando produtos...</p>
          </div>
        ) : resultados.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-4 rounded-[10px] border border-[#2A0A0A] bg-[#141414] p-12 text-center">
            <p className="text-[18px] text-[#B3B3B3]">
              Nenhum produto encontrado com o nome "{termo}".
            </p>
            <Link
              to="/"
              className="flex h-[46px] items-center justify-center rounded-[5px] bg-[#FF0000] px-6 text-[13px] font-bold tracking-wide text-white hover:bg-[#cc0000]"
            >
              VOLTAR PARA A LOJA
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {resultados.map((produto) => (
              <Link
                key={produto.id}
                to={`/produto/${produto.id}`}
                className="group flex flex-col justify-between rounded-[8px] border border-[#2A0A0A] bg-[#141414] p-5 transition-all duration-200 hover:-translate-y-1 hover:border-[#FF0000] hover:shadow-[0_0_20px_rgba(255,0,0,0.2)]"
              >
                <div className="mb-4 flex h-[200px] w-full items-center justify-center rounded-[6px] bg-gradient-to-b from-[#232020] to-[#363535] p-4">
                  <img
                    src={produto.imagemPrincipal || 'https://placehold.co/200x200'}
                    alt={produto.nome}
                    className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-105"
                  />
                </div>

                <div className="flex flex-1 flex-col justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#FFB26B]">
                      {produto.categoria}
                    </span>
                    <h2 className="mt-1 line-clamp-2 text-[16px] font-bold leading-snug text-white">
                      {produto.nome}
                    </h2>
                  </div>

                  <div className="flex flex-col">
                    <span className="text-[22px] font-bold text-[#00C016]">
                      R$ {produto.precoVenda.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                    <span className="text-[11px] text-white/50">
                      {produto.estoque > 0 ? `${produto.estoque} em estoque` : 'Esgotado'}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}