import { useEffect, useState } from 'react'

export default function VagasRecomendadas({
  apiUrl,
  token,
  aoPerderSessao,
  versaoCandidaturas,
}) {
  const [vagas, setVagas] = useState([])
  const [carregando, setCarregando] = useState(false)
  const [consultou, setConsultou] = useState(false)
  const [erro, setErro] = useState('')

  useEffect(() => {
    const controle = new AbortController()

    async function carregar() {
      setCarregando(true)
      setErro('')
      setVagas([])

      try {
        const resposta = await fetch(`${apiUrl}/recomendacoes`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controle.signal,
        })

        if (controle.signal.aborted) return

        if (resposta.status === 401) {
          aoPerderSessao()
          return
        }

        if (!resposta.ok) {
          throw new Error('Falha ao carregar recomendações')
        }

        const dados = await resposta.json()

        if (!controle.signal.aborted) {
          setVagas(dados)
        }
      } catch {
        if (!controle.signal.aborted) {
          setErro('Não foi possível carregar as recomendações. Tente atualizar.')
        }
      } finally {
        if (!controle.signal.aborted) {
          setCarregando(false)
        }
      }
    }

    if (consultou) carregar()
    return () => controle.abort()
  }, [apiUrl, token, aoPerderSessao, consultou, versaoCandidaturas])

  return (
    <section>
      <h2>Vagas recomendadas</h2>

      <button
        type="button"
        disabled={carregando}
        onClick={() => setConsultou(true)}
        hidden={consultou}
      >
        Buscar recomendações
      </button>

      {carregando && <p role="status">Buscando recomendações...</p>}
      {erro && <p role="alert">{erro}</p>}

      {consultou && !carregando && (
        <button type="button" onClick={() => setConsultou(false)}>
          Nova busca
        </button>
      )}

      {consultou && !carregando && !erro && vagas.length === 0 && (
        <p>
          Nenhuma recomendação disponível. Confira se seu perfil tem
          competências ou interesses e se há vagas para as quais você ainda
          pode se candidatar.
        </p>
      )}

      {consultou && vagas.length > 0 && (
        <div className="grade-vagas">
          {vagas.map((vaga) => (
            <article className="card-vaga" key={vaga.id}>
              <h3>{vaga.titulo}</h3>
              <p className="vaga-meta">{vaga.tipo} · {vaga.modalidade}</p>
              <p>{vaga.descricao}</p>
              <p>{vaga.motivo}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}