import { useEffect, useState } from 'react'

export default function MinhasVagas({
  apiUrl,
  token,
  aoPerderSessao,
  versaoVagas,
  aoEncerrar,
}) {
  const [vagas, setVagas] = useState(null)
  const [encerrando, setEncerrando] = useState(false)
  const [erro, setErro] = useState('')

  useEffect(() => {
    const controle = new AbortController()

    async function carregar() {
      setErro('')

      try {
        const resposta = await fetch(`${apiUrl}/minhas-vagas`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controle.signal,
        })

        if (controle.signal.aborted) return
        if (resposta.status === 401) return aoPerderSessao()
        if (!resposta.ok) throw new Error('Não foi possível carregar suas vagas.')

        const dados = await resposta.json()

        if (!controle.signal.aborted) setVagas(dados)
      } catch {
        if (!controle.signal.aborted) {
          setErro('Não foi possível carregar suas vagas.')
        }
      }
    }

    carregar()
    return () => controle.abort()
  }, [apiUrl, token, aoPerderSessao, versaoVagas])

  async function encerrar(vaga) {
    if (!window.confirm(`Encerrar a vaga “${vaga.titulo}”?`)) return

    setEncerrando(true)
    setErro('')

    try {
      const resposta = await fetch(`${apiUrl}/vagas/${vaga.id}/encerrar`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      })

      if (resposta.status === 401) return aoPerderSessao()

      const dados = await resposta.json()

      if (!resposta.ok) {
        throw new Error(dados.mensagem || 'Não foi possível encerrar a vaga.')
      }

      setVagas((atuais) => atuais.map((item) =>
        item.id === vaga.id ? { ...item, encerrada_em: true } : item,
      ))
      aoEncerrar()
    } catch (falha) {
      setErro(falha.message)
    } finally {
      setEncerrando(false)
    }
  }

  return (
    <section>
      <h2>Minhas vagas</h2>

      {erro && <p role="alert">{erro}</p>}
      {vagas === null && !erro && <p>Carregando suas vagas...</p>}
      {vagas?.length === 0 && <p>Você ainda não publicou vagas.</p>}

      {vagas?.map((vaga) => (
        <article className="card-vaga" key={vaga.id}>
          <h3>{vaga.titulo}</h3>
          <p>{vaga.tipo} · {vaga.modalidade}</p>

          {vaga.encerrada_em ? (
            <p>Encerrada</p>
          ) : (
            <button
              type="button"
              disabled={encerrando}
              onClick={() => encerrar(vaga)}
            >
              Encerrar vaga
            </button>
          )}
        </article>
      ))}
    </section>
  )
}