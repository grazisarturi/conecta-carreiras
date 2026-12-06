import { useEffect, useState } from 'react'

const statusPermitidos = ['Enviada', 'Em análise', 'Aprovada', 'Recusada']

export default function CandidaturasRecebidas({ apiUrl, token, aoPerderSessao }) {
  const [candidaturas, setCandidaturas] = useState(null)
  const [salvandoId, setSalvandoId] = useState(null)
  const [erro, setErro] = useState('')
  const [mensagem, setMensagem] = useState('')

  useEffect(() => {
    const controle = new AbortController()

    async function carregar() {
      try {
        const resposta = await fetch(`${apiUrl}/candidaturas/recebidas`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controle.signal,
        })

        if (controle.signal.aborted) return

        if (resposta.status === 401) {
          aoPerderSessao()
          return
        }

        if (!resposta.ok) {
          throw new Error('Falha ao consultar candidaturas')
        }

        const dados = await resposta.json()

        if (!controle.signal.aborted) {
          setCandidaturas(dados)
        }
      } catch {
        if (!controle.signal.aborted) {
          setErro('Não foi possível carregar as candidaturas recebidas.')
        }
      }
    }

    carregar()
    return () => controle.abort()
  }, [apiUrl, token, aoPerderSessao])

  async function mudarStatus(id, status) {
    setSalvandoId(id)
    setErro('')
    setMensagem('')

    try {
      const resposta = await fetch(`${apiUrl}/candidaturas/${id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      })

      if (resposta.status === 401) {
        aoPerderSessao()
        return
      }

      const resultado = await resposta.json()

      if (!resposta.ok) {
        setErro(resultado.mensagem || 'Não foi possível atualizar o status.')
        return
      }

      setCandidaturas((atuais) =>
        atuais.map((candidatura) =>
          candidatura.id === id
            ? { ...candidatura, status: resultado.status }
            : candidatura,
        ),
      )
      setMensagem('Status atualizado com sucesso!')
    } catch {
      setErro('Não foi possível atualizar o status. Tente novamente.')
    } finally {
      setSalvandoId(null)
    }
  }

  return (
    <section>
      <h2>Candidaturas recebidas</h2>

      {candidaturas === null && !erro && <p>Carregando candidaturas...</p>}
      {erro && <p role="alert">{erro}</p>}
      <p role="status">{mensagem}</p>

      {candidaturas?.length === 0 && (
        <p>Suas vagas ainda não receberam candidaturas.</p>
      )}

      {candidaturas?.map((candidatura) => (
        <article className="card-vaga" key={candidatura.id}>
          <h3>{candidatura.titulo}</h3>
          <p>Estudante: {candidatura.estudante}</p>

          <label>
            Status da candidatura
            <select
              value={candidatura.status}
              disabled={salvandoId !== null || candidatura.status === 'Retirada'}
              onChange={(event) =>
                mudarStatus(candidatura.id, event.target.value)
              }
            >
                {candidatura.status === 'Retirada' && (
                    <option value="Retirada">Retirada</option>
                    )}
              {statusPermitidos.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </label>
        </article>
      ))}
    </section>
  )
}