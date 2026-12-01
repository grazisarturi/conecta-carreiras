import { useEffect, useState } from 'react'

export default function PerfilEstudante({ apiUrl, token, aoPerderSessao }) {
  const [perfil, setPerfil] = useState(null)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const [mensagem, setMensagem] = useState('')

  useEffect(() => {
    const controle = new AbortController()

    async function carregarPerfil() {
      try {
        const resposta = await fetch(`${apiUrl}/perfil`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controle.signal,
        })

        if (resposta.status === 401) {
          aoPerderSessao()
          return
        }

        if (!resposta.ok) {
          throw new Error('Não foi possível carregar o perfil.')
        }

        setPerfil(await resposta.json())
      } catch {
        if (!controle.signal.aborted) {
          setErro('Não foi possível carregar o perfil. Saia e entre novamente para tentar de novo.')
        }
      }
    }

    carregarPerfil()
    return () => controle.abort()
  }, [apiUrl, token, aoPerderSessao])

  function alterarCampo(event) {
    const { name, value } = event.target
    setPerfil((atual) => ({ ...atual, [name]: value }))
    setMensagem('')
  }

  async function enviarPerfil(event) {
    event.preventDefault()
    setSalvando(true)
    setErro('')
    setMensagem('')

    try {
      const resposta = await fetch(`${apiUrl}/perfil`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(perfil),
      })

      if (resposta.status === 401) {
        aoPerderSessao()
        return
      }

      const resultado = await resposta.json()

      if (!resposta.ok) {
        setErro(resultado.mensagem || 'Não foi possível salvar o perfil.')
        return
      }

      setPerfil(resultado)
      setMensagem('Perfil salvo com sucesso!')
    } catch {
      setErro('Não foi possível salvar o perfil. Confira se a API está rodando.')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <section>
      <h2>Meu perfil</h2>

      {!perfil && !erro && <p>Carregando perfil...</p>}
      {erro && <p role="alert">{erro}</p>}

      {perfil && (
        <form onSubmit={enviarPerfil}>
          <fieldset disabled={salvando}>
            <legend>Dados acadêmicos</legend>

            <p>
              <label>
                Curso
                <input
                  name="curso"
                  value={perfil.curso}
                  onChange={alterarCampo}
                  maxLength={100}
                  required
                />
              </label>
            </p>

            <p>
              <label>
                Competências (separe por vírgulas)
                <textarea
                  name="competencias"
                  value={perfil.competencias}
                  onChange={alterarCampo}
                  maxLength={500}
                  rows={2}
                />
              </label>
            </p>

            <p>
              <label>
                Interesses (separe por vírgulas)
                <textarea
                  name="interesses"
                  value={perfil.interesses}
                  onChange={alterarCampo}
                  maxLength={500}
                  rows={2}
                />
              </label>
            </p>

            <button type="submit">
              {salvando ? 'Salvando...' : 'Salvar perfil'}
            </button>
          </fieldset>

          <p role="status">{mensagem}</p>
        </form>
      )}
    </section>
  )
}