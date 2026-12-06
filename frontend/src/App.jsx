import MinhasVagas from './MinhasVagas.jsx'
import { useCallback, useEffect, useState } from 'react'
import PerfilEstudante from './PerfilEstudante.jsx'
import CandidaturasRecebidas from './CandidaturasRecebidas.jsx'
import VagasRecomendadas from './VagasRecomendadas.jsx'
import './App.css'

const API_URL = 'http://localhost:3001'

export default function App() {
  const [vagas, setVagas] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [retornoCadastro, setRetornoCadastro] = useState('')
  const [sessao, setSessao] = useState(null)
  const [entrando, setEntrando] = useState(false)
  const [erroLogin, setErroLogin] = useState('')

  const [tipoFiltro, setTipoFiltro] = useState('')
  const [modalidadeFiltro, setModalidadeFiltro] = useState('')
  const [versaoVagas, setVersaoVagas] = useState(0)

  const [candidaturas, setCandidaturas] = useState([])
  const [carregandoCandidaturas, setCarregandoCandidaturas] = useState(true)
  const [erroCandidaturas, setErroCandidaturas] = useState('')
  const [enviandoCandidatura, setEnviandoCandidatura] = useState(null)
  const [mensagemCandidatura, setMensagemCandidatura] = useState('')
  const [versaoCandidaturas, setVersaoCandidaturas] = useState(0)

  const [retirando, setRetirando] = useState(false)

  const tokenEstudante =
    sessao?.usuario.papel === 'estudante' ? sessao.token : null
    
  const aoPerderSessao = useCallback(() => {
    setSessao(null)
    setErroLogin('Sua sessão terminou. Entre novamente para continuar.')
  }, [])

  useEffect(() => {
    const controle = new AbortController()

    async function carregarVagas() {
      const parametros = new URLSearchParams()

      if (tipoFiltro) parametros.set('tipo', tipoFiltro)
      if (modalidadeFiltro) parametros.set('modalidade', modalidadeFiltro)

      setCarregando(true)
      setErro('')
      setVagas([])

      try {
        const resposta = await fetch(`${API_URL}/vagas?${parametros}`, {
          signal: controle.signal,
        })

        if (!resposta.ok) {
          throw new Error(`A API retornou ${resposta.status}`)
        }

        const dados = await resposta.json()

        if (!controle.signal.aborted) {
          setVagas(dados)
        }
      } catch {
        if (!controle.signal.aborted) {
          setErro('Não foi possível carregar as vagas.')
        }
      } finally {
        if (!controle.signal.aborted) {
          setCarregando(false)
        }
      }
    }

    carregarVagas()
    return () => controle.abort()
  }, [tipoFiltro, modalidadeFiltro, versaoVagas])

  useEffect(() => {
    if (!tokenEstudante) return

    const controle = new AbortController()

    async function carregarCandidaturas() {
      setCarregandoCandidaturas(true)
      setErroCandidaturas('')

      try {
        const resposta = await fetch(`${API_URL}/candidaturas`, {
          headers: { Authorization: `Bearer ${tokenEstudante}` },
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
          setErroCandidaturas('Não foi possível carregar suas candidaturas.')
        }
      } finally {
        if (!controle.signal.aborted) {
          setCarregandoCandidaturas(false)
        }
      }
    }

    carregarCandidaturas()
    return () => controle.abort()
  }, [tokenEstudante, aoPerderSessao, versaoCandidaturas])

  async function entrar(event) {
    event.preventDefault()

    const formulario = event.currentTarget
    const dados = Object.fromEntries(new FormData(formulario))

    setEntrando(true)
    setErroLogin('')
    setRetornoCadastro('')

    try {
      const resposta = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dados),
      })

      const resultado = await resposta.json()

      if (!resposta.ok) {
        setErroLogin(resultado.mensagem || 'Não foi possível entrar.')
        return
      }

      formulario.reset()
      setSessao(resultado)
    } catch {
      setErroLogin('Não foi possível entrar. Confira se a API está rodando.')
    } finally {
      setEntrando(false)
    }
  }

  function sair() {
    setSessao(null)
    setErroLogin('')
    setRetornoCadastro('')
    setCandidaturas([])
    setCarregandoCandidaturas(true)
    setErroCandidaturas('')
    setMensagemCandidatura('')
  }

  async function cadastrarVaga(event) {
    event.preventDefault()

    if (sessao?.usuario.papel !== 'divulgador') return

    const formulario = event.currentTarget
    const dados = Object.fromEntries(new FormData(formulario))

    setSalvando(true)
    setRetornoCadastro('')

    try {
      const resposta = await fetch(`${API_URL}/vagas`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessao.token}`,
        },
        body: JSON.stringify(dados),
      })

      if (resposta.status === 401) {
        setSessao(null)
        setErroLogin('Sua sessão terminou. Entre novamente para publicar.')
        return
      }

      const resultado = await resposta.json()

      if (!resposta.ok) {
        setRetornoCadastro(resultado.mensagem || 'Não foi possível cadastrar a vaga.')
        return
      }

      setVersaoVagas((atual) => atual + 1)
      formulario.reset()
      setRetornoCadastro('Vaga cadastrada com sucesso!')
    } catch (erro) {
      console.error(erro)
      setRetornoCadastro(
        'Não foi possível cadastrar a vaga. Confira se a API está rodando.',
      )
    } finally {
      setSalvando(false)
    }
  }

  async function candidatarSe(vagaId) {
    if (!tokenEstudante || retirando || enviandoCandidatura !== null) return

    setEnviandoCandidatura(vagaId)
    setMensagemCandidatura('')

    try {
      const resposta = await fetch(`${API_URL}/vagas/${vagaId}/candidaturas`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenEstudante}` },
      })

      if (resposta.status === 401) {
        aoPerderSessao()
        return
      }

      const resultado = await resposta.json()

      if (resposta.ok || resposta.status === 409) {
        setVersaoCandidaturas((atual) => atual + 1)
      }

      setMensagemCandidatura(
        resposta.ok
          ? 'Candidatura enviada com sucesso!'
          : resultado.mensagem || 'Não foi possível enviar a candidatura.',
      )
    } catch {
      setMensagemCandidatura('Não foi possível enviar a candidatura. Tente novamente.')
    } finally {
      setEnviandoCandidatura(null)
    }
  }

  async function retirarCandidatura(candidatura) {
    if (!tokenEstudante || retirando || enviandoCandidatura !== null) return
    if (!window.confirm(`Retirar sua candidatura para “${candidatura.titulo}”?`)) return

    setRetirando(true)
    setMensagemCandidatura('')

    try {
      const resposta = await fetch(
        `${API_URL}/candidaturas/${candidatura.id}/retirar`,
        {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${tokenEstudante}` },
        },
      )

      if (resposta.status === 401) return aoPerderSessao()

      const dados = await resposta.json()

      if (!resposta.ok) {
        setMensagemCandidatura(dados.mensagem || 'Não foi possível retirar a candidatura.')
        setVersaoCandidaturas((atual) => atual + 1)
        return
      }

      setCandidaturas((atuais) => atuais.map((item) =>
        item.id === candidatura.id ? { ...item, status: dados.status } : item,
      ))
      setMensagemCandidatura('Candidatura retirada com sucesso.')
      setVersaoCandidaturas((atual) => atual + 1)
    } catch {
      setMensagemCandidatura('Não foi possível retirar a candidatura. Tente novamente.')
    } finally {
      setRetirando(false)
    }
  }

  return (
    <main>
      <h1>ConectaCarreiras</h1>

      <section>
        <h2>Conta</h2>

        {sessao?.usuario.papel === 'estudante' && (
          <PerfilEstudante
            key={sessao.usuario.id}
            apiUrl={API_URL}
            token={sessao.token}
            aoPerderSessao={aoPerderSessao}
          />
        )}

        {sessao ? (
          <>
            <p>
              Olá, {sessao.usuario.nome}! Sua conta é de {sessao.usuario.papel}.
            </p>
            <button type="button" disabled={salvando || retirando || enviandoCandidatura !== null} onClick={sair}>
              Sair
            </button>
          </>
        ) : (
          <form onSubmit={entrar}>
            <p>
              <label>
                E-mail
                <input name="email" type="email" autoComplete="username" required />
              </label>
            </p>

            <p>
              <label>
                Senha
                <input
                  name="senha"
                  type="password"
                  autoComplete="current-password"
                  required
                />
              </label>
            </p>

            <button type="submit" disabled={entrando}>
              {entrando ? 'Entrando...' : 'Entrar'}
            </button>

            {erroLogin && <p role="alert">{erroLogin}</p>}
          </form>
        )}
      </section>

      {sessao?.usuario.papel === 'divulgador' && (
        <section>
          <h2>Publicar vaga</h2>

          <form onSubmit={cadastrarVaga}>
            <p>
              <label>
                Título da vaga
                <input name="titulo" required />
              </label>
            </p>

            <p>
              <label>
                Tipo
                <select name="tipo" defaultValue="" required>
                  <option value="" disabled>Selecione o tipo</option>
                  <option>Estágio</option>
                  <option>Emprego</option>
                  <option>Projeto acadêmico</option>
                </select>
              </label>
            </p>

            <p>
              <label>
                Modalidade
                <select name="modalidade" defaultValue="" required>
                  <option value="" disabled>Selecione a modalidade</option>
                  <option>Presencial</option>
                  <option>Remoto</option>
                  <option>Híbrido</option>
                </select>
              </label>
            </p>

            <p>
              <label>
                Descrição
                <textarea name="descricao" rows={4} required />
              </label>
            </p>

            <button type="submit" disabled={salvando || carregando}>
              {salvando ? 'Publicando...' : 'Publicar vaga'}
            </button>

            <p role="status">{retornoCadastro}</p>
          </form>
        </section>
      )}

      {tokenEstudante && (
        <section>
          <h2>Minhas candidaturas</h2>
          <p role="status">{mensagemCandidatura}</p>

          {carregandoCandidaturas && <p>Carregando candidaturas...</p>}
          {erroCandidaturas && <p role="alert">{erroCandidaturas}</p>}

          {!carregandoCandidaturas && !erroCandidaturas && (
            candidaturas.length === 0 ? (
              <p>Você ainda não se candidatou a nenhuma vaga.</p>
            ) : (
              <ul>
                {candidaturas.map((candidatura) => (
                  <li key={candidatura.id}>
                    {candidatura.titulo} · {candidatura.status}

                    {['Enviada', 'Em análise'].includes(candidatura.status) && (
                      <>
                        {' '}
                        <button
                          type="button"
                          disabled={retirando || enviandoCandidatura !== null}
                          onClick={() => retirarCandidatura(candidatura)}
                        >
                          Retirar candidatura
                        </button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )
          )}
        </section>
      )}

      {sessao?.usuario.papel === 'divulgador' && (
        <MinhasVagas
          key={sessao.token}
          apiUrl={API_URL}
          token={sessao.token}
          aoPerderSessao={aoPerderSessao}
          versaoVagas={versaoVagas}
          aoEncerrar={() => setVersaoVagas((atual) => atual + 1)}
        />
      )}

      {sessao?.usuario.papel === 'divulgador' && (
        <CandidaturasRecebidas
          key={sessao.usuario.id}
          apiUrl={API_URL}
          token={sessao.token}
          aoPerderSessao={aoPerderSessao}
        />
      )}

      {tokenEstudante && (
        <VagasRecomendadas
          key={tokenEstudante}
          apiUrl={API_URL}
          token={tokenEstudante}
          aoPerderSessao={aoPerderSessao}
          versaoCandidaturas={versaoCandidaturas}
        />
      )}

      <h2>Oportunidades disponíveis</h2>

      <div className="filtros-vagas">
        <label>
          Tipo de oportunidade
          <select
            value={tipoFiltro}
            onChange={(event) => setTipoFiltro(event.target.value)}
          >
            <option value="">Todos os tipos</option>
            <option>Estágio</option>
            <option>Emprego</option>
            <option>Projeto acadêmico</option>
          </select>
        </label>

        <label>
          Modalidade
          <select
            value={modalidadeFiltro}
            onChange={(event) => setModalidadeFiltro(event.target.value)}
          >
            <option value="">Todas as modalidades</option>
            <option>Presencial</option>
            <option>Remoto</option>
            <option>Híbrido</option>
          </select>
        </label>
      </div>

      {carregando && <p>Carregando vagas...</p>}
      {erro && <p role="alert">{erro}</p>}
      {!carregando && !erro && vagas.length === 0 && (
        <p>
          {tipoFiltro || modalidadeFiltro
            ? 'Nenhuma vaga encontrada com os filtros selecionados.'
            : 'Nenhuma vaga disponível no momento.'}
        </p>
      )}

      <div className="grade-vagas">
        {vagas.map((vaga) => {
          const jaCandidatado = candidaturas.some(
            (candidatura) =>
              candidatura.vaga_id === vaga.id && candidatura.status !== 'Retirada',
          )

          return (
            <article className="card-vaga" key={vaga.id}>
              <h3>{vaga.titulo}</h3>
              <p className="vaga-meta">{vaga.tipo} · {vaga.modalidade}</p>
              <p>{vaga.descricao}</p>

              {tokenEstudante && (
                <p>
                  <button
                    type="button"
                    disabled={
                      jaCandidatado ||
                      carregandoCandidaturas ||
                      retirando ||
                      enviandoCandidatura !== null
                    }
                    onClick={() => candidatarSe(vaga.id)}
                  >
                    {jaCandidatado
                      ? 'Já se candidatou'
                      : enviandoCandidatura === vaga.id
                        ? 'Enviando...'
                        : 'Candidatar-se'}
                  </button>
                </p>
              )}
            </article>
          )
        })}
      </div>
    </main>
  )
}