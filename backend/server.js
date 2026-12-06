const express = require('express')
const cors = require('cors')
const path = require('node:path')
const { DatabaseSync } = require('node:sqlite')
const { randomBytes, scrypt, timingSafeEqual } = require('node:crypto')
const { promisify } = require('node:util')

const { recomendarVagas } = require('./recomendacoes')

const gerarHash = promisify(scrypt)

const app = express()
const port = 3001
const db = new DatabaseSync(path.join(__dirname, 'conecta-carreiras.db'))

app.use(cors({ origin: 'http://localhost:5173' }))
app.use(express.json())

db.exec(`
  CREATE TABLE IF NOT EXISTS vagas (
    id INTEGER PRIMARY KEY,
    titulo TEXT NOT NULL,
    tipo TEXT NOT NULL,
    modalidade TEXT NOT NULL,
    descricao TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY,
    nome TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    senha_hash TEXT NOT NULL,
    papel TEXT NOT NULL CHECK (papel IN ('estudante', 'divulgador'))
  );

  CREATE TABLE IF NOT EXISTS perfis_estudantes (
    usuario_id INTEGER PRIMARY KEY REFERENCES usuarios(id),
    curso TEXT NOT NULL,
    competencias TEXT NOT NULL,
    interesses TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS candidaturas (
  id INTEGER PRIMARY KEY,
  estudante_id INTEGER NOT NULL REFERENCES usuarios(id),
  vaga_id INTEGER NOT NULL REFERENCES vagas(id),
  status TEXT NOT NULL DEFAULT 'Enviada',
  criada_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (estudante_id, vaga_id)
);
`)

const colunasVagas = db.prepare('PRAGMA table_info(vagas)').all()

if (!colunasVagas.some((coluna) => coluna.name === 'divulgador_id')) {
  db.exec(`
    ALTER TABLE vagas
    ADD COLUMN divulgador_id INTEGER REFERENCES usuarios(id);
  `)
}

if (!colunasVagas.some((coluna) => coluna.name === 'encerrada_em')) {
  db.exec('ALTER TABLE vagas ADD COLUMN encerrada_em TEXT')
}

const listarVagas = db.prepare(`
  SELECT id, titulo, tipo, modalidade, descricao
  FROM vagas
  WHERE encerrada_em IS NULL
    AND (? IS NULL OR tipo = ?)
    AND (? IS NULL OR modalidade = ?)
  ORDER BY id DESC
`)

const inserirVaga = db.prepare(`
  INSERT INTO vagas (titulo, tipo, modalidade, descricao, divulgador_id)
  VALUES (?, ?, ?, ?, ?)
`)

const inserirUsuario = db.prepare(`
  INSERT INTO usuarios (nome, email, senha_hash, papel)
  VALUES (?, ?, ?, ?)
  ON CONFLICT(email) DO NOTHING
`)

const buscarUsuarioPorEmail = db.prepare(`
  SELECT id, nome, email, senha_hash, papel
  FROM usuarios
  WHERE email = ?
`)

const buscarPerfil = db.prepare(`
  SELECT curso, competencias, interesses
  FROM perfis_estudantes
  WHERE usuario_id = ?
`)

const salvarPerfil = db.prepare(`
  INSERT INTO perfis_estudantes (usuario_id, curso, competencias, interesses)
  VALUES (?, ?, ?, ?)
  ON CONFLICT(usuario_id) DO UPDATE SET
    curso = excluded.curso,
    competencias = excluded.competencias,
    interesses = excluded.interesses
`)

const buscarVagaPorId = db.prepare(`
  SELECT id, encerrada_em FROM vagas WHERE id = ?
`)

const inserirCandidatura = db.prepare(`
  INSERT INTO candidaturas (estudante_id, vaga_id)
  SELECT ?, id
  FROM vagas
  WHERE id = ? AND encerrada_em IS NULL
  ON CONFLICT(estudante_id, vaga_id) DO UPDATE SET
    status = 'Enviada',
    criada_em = CURRENT_TIMESTAMP
  WHERE candidaturas.status = 'Retirada'
`)

const listarMinhasVagas = db.prepare(`
  SELECT id, titulo, tipo, modalidade, encerrada_em
  FROM vagas
  WHERE divulgador_id = ?
  ORDER BY id DESC
`)

const encerrarMinhaVaga = db.prepare(`
  UPDATE vagas
  SET encerrada_em = COALESCE(encerrada_em, CURRENT_TIMESTAMP)
  WHERE id = ? AND divulgador_id = ?
`)

const retirarMinhaCandidatura = db.prepare(`
  UPDATE candidaturas
  SET status = 'Retirada'
  WHERE id = ?
    AND estudante_id = ?
    AND status IN ('Enviada', 'Em análise')
`)

const buscarMinhaCandidatura = db.prepare(`
  SELECT status
  FROM candidaturas
  WHERE id = ? AND estudante_id = ?
`)

const listarCandidaturas = db.prepare(`
  SELECT candidaturas.id, candidaturas.vaga_id, vagas.titulo,
         candidaturas.status, candidaturas.criada_em
  FROM candidaturas
  JOIN vagas ON vagas.id = candidaturas.vaga_id
  WHERE candidaturas.estudante_id = ?
  ORDER BY candidaturas.id DESC
`)

const listarCandidaturasRecebidas = db.prepare(`
  SELECT c.id, v.titulo, u.nome AS estudante, c.status
  FROM candidaturas AS c
  JOIN vagas AS v ON v.id = c.vaga_id
  JOIN usuarios AS u ON u.id = c.estudante_id
  WHERE v.divulgador_id = ?
  ORDER BY c.id DESC
`)

const atualizarStatusCandidatura = db.prepare(`
  UPDATE candidaturas
  SET status = ?
  WHERE id = ?
    AND vaga_id IN (
      SELECT id FROM vagas WHERE divulgador_id = ?
    )
    AND status <> 'Retirada'
`)

const statusPermitidos = ['Enviada', 'Em análise', 'Aprovada', 'Recusada']

const sessoes = new Map()
const duracaoSessaoMs = 60 * 60 * 1000

const tipos = ['Estágio', 'Emprego', 'Projeto acadêmico']
const modalidades = ['Presencial', 'Remoto', 'Híbrido']

function exigirPapel(papel, mensagem) {
  return (req, res, next) => {
    const autorizacao = req.get('Authorization') ?? ''
    const token = autorizacao.match(/^Bearer ([a-f0-9]{64})$/i)?.[1]
    const sessao = sessoes.get(token)

    if (!sessao) {
      return res.status(401).json({ mensagem: 'Faça login para continuar.' })
    }

    if (sessao.expiraEm <= Date.now()) {
      sessoes.delete(token)
      return res.status(401).json({
        mensagem: 'Sessão expirada. Entre novamente.',
      })
    }

    if (sessao.usuario.papel !== papel) {
      return res.status(403).json({ mensagem })
    }

    req.usuario = sessao.usuario
    next()
  }
}

const exigirDivulgador = exigirPapel(
  'divulgador',
  'Somente divulgadores podem publicar vagas.',
)

const exigirEstudante = exigirPapel(
  'estudante',
  'Somente estudantes podem acessar o perfil de estudante.',
)

app.get('/vagas', (req, res) => {
  const { tipo, modalidade } = req.query

  if (
    (tipo !== undefined && !tipos.includes(tipo)) ||
    (modalidade !== undefined && !modalidades.includes(modalidade))
  ) {
    return res.status(400).json({
      mensagem: 'Selecione um tipo e uma modalidade válidos.',
    })
  }

  const tipoSelecionado = tipo ?? null
  const modalidadeSelecionada = modalidade ?? null

  return res.json(listarVagas.all(
    tipoSelecionado,
    tipoSelecionado,
    modalidadeSelecionada,
    modalidadeSelecionada,
  ))
})

app.post('/vagas', exigirDivulgador, (req, res) => {
  const { titulo, tipo, modalidade, descricao } = req.body ?? {}

  if (
    typeof titulo !== 'string' ||
    !titulo.trim() ||
    typeof descricao !== 'string' ||
    !descricao.trim() ||
    !tipos.includes(tipo) ||
    !modalidades.includes(modalidade)
  ) {
    return res.status(400).json({
      mensagem: 'Preencha o título e a descrição e selecione um tipo e uma modalidade válidos.',
    })
  }

  const vaga = {
    titulo: titulo.trim(),
    tipo,
    modalidade,
    descricao: descricao.trim(),
  }

  const resultado = inserirVaga.run(
    vaga.titulo,
    vaga.tipo,
    vaga.modalidade,
    vaga.descricao,
    req.usuario.id,
  )

  return res.status(201).json({ id: resultado.lastInsertRowid, ...vaga })
})

app.post('/auth/cadastro', async (req, res) => {
  const { nome, email, senha, papel } = req.body ?? {}

  const nomeLimpo = typeof nome === 'string' ? nome.trim() : ''
  const emailNormalizado = typeof email === 'string'
    ? email.trim().toLowerCase()
    : ''

  if (
    !nomeLimpo ||
    nomeLimpo.length > 100 ||
    emailNormalizado.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNormalizado) ||
    typeof senha !== 'string' ||
    senha.length < 12 ||
    senha.length > 128 ||
    !['estudante', 'divulgador'].includes(papel)
  ) {
    return res.status(400).json({
      mensagem: 'Informe um nome, um e-mail válido, uma senha de 12 a 128 caracteres e um tipo de conta.',
    })
  }

  try {
    const salt = randomBytes(16).toString('hex')
    const hash = await gerarHash(senha, salt, 64)
    const senhaHash = `${salt}:${hash.toString('hex')}`

    const resultado = inserirUsuario.run(
      nomeLimpo,
      emailNormalizado,
      senhaHash,
      papel,
    )

    if (resultado.changes === 0) {
      return res.status(409).json({
        mensagem: 'Este e-mail já está cadastrado.',
      })
    }

    return res.status(201).json({
      id: resultado.lastInsertRowid,
      nome: nomeLimpo,
      email: emailNormalizado,
      papel,
    })
  } catch (erro) {
    console.error('Erro ao cadastrar usuário:', erro)
    return res.status(500).json({
      mensagem: 'Não foi possível concluir o cadastro.',
    })
  }
})

app.post('/auth/login', async (req, res) => {
  const { email, senha } = req.body ?? {}

  const emailNormalizado = typeof email === 'string'
    ? email.trim().toLowerCase()
    : ''

  if (
    !emailNormalizado ||
    emailNormalizado.length > 254 ||
    typeof senha !== 'string' ||
    !senha ||
    senha.length > 128
  ) {
    return res.status(400).json({ mensagem: 'Informe o e-mail e a senha.' })
  }

  try {
    const usuario = buscarUsuarioPorEmail.get(emailNormalizado)

    const [salt, hashHex] = usuario
      ? usuario.senha_hash.split(':')
      : ['0'.repeat(32), '0'.repeat(128)]

    const hashInformado = await gerarHash(senha, salt, 64)
    const hashSalvo = Buffer.from(hashHex, 'hex')
    const senhaCorreta = timingSafeEqual(hashInformado, hashSalvo)

    if (!usuario || !senhaCorreta) {
      return res.status(401).json({ mensagem: 'E-mail ou senha inválidos.' })
    }

    const token = randomBytes(32).toString('hex')
    const agora = Date.now()
    const conta = {
      id: usuario.id,
      nome: usuario.nome,
      papel: usuario.papel,
    }

    for (const [tokenAntigo, sessao] of sessoes) {
      if (sessao.expiraEm <= agora) {
        sessoes.delete(tokenAntigo)
      }
    }

    sessoes.set(token, {
      usuario: conta,
      expiraEm: agora + duracaoSessaoMs,
    })

    return res.json({ token, usuario: conta })
  } catch (erro) {
    console.error('Erro ao fazer login:', erro)
    return res.status(500).json({ mensagem: 'Não foi possível entrar.' })
  }
})

app.get('/perfil', exigirEstudante, (req, res) => {
  const perfil = buscarPerfil.get(req.usuario.id)

  return res.json(perfil ?? {
    curso: '',
    competencias: '',
    interesses: '',
  })
})

app.put('/perfil', exigirEstudante, (req, res) => {
  const { curso, competencias, interesses } = req.body ?? {}

  if (
    typeof curso !== 'string' ||
    !curso.trim() ||
    curso.trim().length > 100 ||
    typeof competencias !== 'string' ||
    competencias.trim().length > 500 ||
    typeof interesses !== 'string' ||
    interesses.trim().length > 500
  ) {
    return res.status(400).json({
      mensagem: 'Informe um curso de até 100 caracteres. Competências e interesses aceitam até 500 caracteres cada.',
    })
  }

  const perfil = {
    curso: curso.trim(),
    competencias: competencias.trim(),
    interesses: interesses.trim(),
  }

  salvarPerfil.run(
    req.usuario.id,
    perfil.curso,
    perfil.competencias,
    perfil.interesses,
  )

  return res.json(perfil)
})

app.post('/vagas/:id/candidaturas', exigirEstudante, (req, res) => {
  const vagaId = Number(req.params.id)

  if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isSafeInteger(vagaId)) {
    return res.status(400).json({ mensagem: 'ID de vaga inválido.' })
  }

  const resultado = inserirCandidatura.run(req.usuario.id, vagaId)

  if (resultado.changes === 0) {
    const vaga = buscarVagaPorId.get(vagaId)

    if (!vaga) {
      return res.status(404).json({ mensagem: 'Vaga não encontrada.' })
    }

    if (vaga.encerrada_em) {
      return res.status(409).json({ mensagem: 'Esta vaga foi encerrada.' })
    }

    return res.status(409).json({
      mensagem: 'Você já se candidatou a esta vaga.',
    })
  }

  return res.status(201).json({
    vaga_id: vagaId,
    status: 'Enviada',
  })
})

app.get('/candidaturas', exigirEstudante, (req, res) => {
  return res.json(listarCandidaturas.all(req.usuario.id))
})


app.get('/candidaturas/recebidas', exigirDivulgador, (req, res) => {
  return res.json(listarCandidaturasRecebidas.all(req.usuario.id))
})

app.patch('/candidaturas/:id/status', exigirDivulgador, (req, res) => {
  const id = Number(req.params.id)
  const { status } = req.body ?? {}

  if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isSafeInteger(id)) {
    return res.status(400).json({ mensagem: 'ID de candidatura inválido.' })
  }

  if (!statusPermitidos.includes(status)) {
    return res.status(400).json({ mensagem: 'Selecione um status válido.' })
  }

  const resultado = atualizarStatusCandidatura.run(status, id, req.usuario.id)

  if (resultado.changes === 0) {
    return res.status(404).json({
      mensagem: 'Candidatura não encontrada nas suas vagas.',
    })
  }

  return res.json({ id, status })
})

app.get('/recomendacoes', exigirEstudante, async (req, res) => {
  try {
    const perfil = buscarPerfil.get(req.usuario.id)

    const vagasJaCandidatadas = new Set(
      listarCandidaturas.all(req.usuario.id)
        .filter((item) => item.status !== 'Retirada')
        .map((item) => item.vaga_id),
    )

    // O null desativa os filtros de tipo e modalidade dessa consulta.
    const vagas = listarVagas.all(null, null, null, null)
      .filter((vaga) => !vagasJaCandidatadas.has(vaga.id))

    return res.json(await recomendarVagas(perfil, vagas))
  } catch (erro) {
    console.error('Erro ao gerar recomendações:', erro)
    return res.status(503).json({
      mensagem: 'As recomendações estão indisponíveis no momento.',
    })
  }
})

app.get('/minhas-vagas', exigirDivulgador, (req, res) => {
  return res.json(listarMinhasVagas.all(req.usuario.id))
})

app.patch('/vagas/:id/encerrar', exigirDivulgador, (req, res) => {
  const id = Number(req.params.id)

  if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isSafeInteger(id)) {
    return res.status(400).json({ mensagem: 'ID de vaga inválido.' })
  }

  const resultado = encerrarMinhaVaga.run(id, req.usuario.id)

  if (resultado.changes === 0) {
    return res.status(404).json({ mensagem: 'Vaga não encontrada nas suas vagas.' })
  }

  return res.json({ id, encerrada: true })
})

app.patch('/candidaturas/:id/retirar', exigirEstudante, (req, res) => {
  const id = Number(req.params.id)

  if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isSafeInteger(id)) {
    return res.status(400).json({ mensagem: 'ID de candidatura inválido.' })
  }

  const resultado = retirarMinhaCandidatura.run(id, req.usuario.id)

  if (resultado.changes === 0) {
    const candidatura = buscarMinhaCandidatura.get(id, req.usuario.id)

    if (!candidatura) {
      return res.status(404).json({ mensagem: 'Candidatura não encontrada.' })
    }

    if (candidatura.status !== 'Retirada') {
      return res.status(409).json({
        mensagem: 'Só é possível retirar candidaturas enviadas ou em análise.',
      })
    }
  }

  return res.json({ id, status: 'Retirada' })
})

app.listen(port, () => {
  console.log(`API disponível em http://localhost:${port}/vagas`)
})