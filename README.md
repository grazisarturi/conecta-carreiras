# ConectaCarreiras

Plataforma de estágios, empregos e projetos acadêmicos. Estudantes podem filtrar vagas, acompanhar e retirar candidaturas e receber recomendações com base no perfil. Divulgadores podem publicar e encerrar vagas e atualizar o status das candidaturas recebidas.

**Autoras:** Grazieli Maria Sarturi e Ana Clara Santana

## Como rodar localmente

Use **Node.js 24** e **npm**. Clone o repositório ou baixe e extraia o ZIP. Abra a pasta que contém `backend` e `frontend` no VS Code.

### 1. Inicie o backend

No primeiro terminal, partindo da raiz do projeto, rode:

```powershell
cd backend
npm ci
node server.js
```

A API estará disponível em [http://localhost:3001/vagas](http://localhost:3001/vagas). O SQLite cria o banco local na primeira execução.

### 2. Inicie o frontend

Deixe o backend rodando. Abra outro terminal na raiz do projeto e rode:

```powershell
cd frontend
npm ci
npm run dev -- --port 5173 --strictPort
```

Abra o site em [http://localhost:5173](http://localhost:5173). Mantenha os dois terminais abertos enquanto usar a aplicação.

## Como testar o MVP

Uma instalação nova começa com o banco vazio. Crie uma conta de estudante e outra de divulgador pela rota de cadastro da API. Com o backend rodando, use estes comandos em um terminal PowerShell:

### Cadastrar no MVP

## Estudante

Invoke-RestMethod -Uri $cadastro -Method Post -ContentType 'application/json' -Body (@{
    nome = 'Estudante Teste'
    email = 'estudante@example.test'
    senha = 'SenhaDeTeste123!'
    papel = 'estudante'
} | ConvertTo-Json)

## Divulgador

Invoke-RestMethod -Uri $cadastro -Method Post -ContentType 'application/json' -Body (@{
    nome = 'Divulgador Teste'
    email = 'divulgador@example.test'
    senha = 'OutraSenhaDeTeste123!'
    papel = 'divulgador'
} | ConvertTo-Json)
```

1. Entre como divulgador e publique uma vaga.
2. Entre como estudante, preencha competências e interesses no perfil e clique em **Buscar recomendações** antes de se candidatar.
3. Candidate-se pela lista de vagas. Confira o registro em **Minhas candidaturas**.
4. Volte à conta do divulgador, altere o status em **Candidaturas recebidas** e confira a atualização na conta do estudante.

Na primeira consulta às recomendações, o backend pode demorar mais porque baixa os arquivos do modelo. Essa etapa precisa de conexão com a internet. O modelo roda localmente após o download.