let carregamentoModelo

async function gerarEmbeddings(textos) {
  carregamentoModelo ??= import('@huggingface/transformers')
    .then(({ pipeline }) =>
      pipeline('feature-extraction', 'Xenova/multilingual-e5-small', {
        dtype: 'q8',
      }),
    )
    .catch((erro) => {
      carregamentoModelo = undefined
      throw erro
    })

  const modelo = await carregamentoModelo
  const saida = await modelo(textos, {
    pooling: 'mean',
    normalize: true,
  })

  return saida.tolist()
}

async function recomendarVagas(perfil, vagas) {
  const interesses = [
    perfil?.competencias?.trim(),
    perfil?.interesses?.trim(),
  ].filter(Boolean).join(', ')

  if (!interesses || vagas.length === 0) return []

  const [vetorPerfil, ...vetoresVagas] = await gerarEmbeddings([
    `query: ${interesses}`,
    ...vagas.map((vaga) => `passage: ${vaga.titulo}. ${vaga.descricao}`),
  ])

  return vagas
    .map((vaga, indice) => {
      const vetorVaga = vetoresVagas[indice]
      const similaridade = vetorPerfil.reduce(
        (total, valor, posicao) => total + valor * vetorVaga[posicao],
        0,
      )

      return { ...vaga, similaridade }
    })
    .sort((a, b) => b.similaridade - a.similaridade)
    .slice(0, 5)
    .map(({ similaridade, ...vaga }) => ({
      ...vaga,
      motivo: 'Vaga relacionada às competências e aos interesses do seu perfil.',
    }))
}

module.exports = { recomendarVagas }