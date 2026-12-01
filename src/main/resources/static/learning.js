export const concepts = [
  {
    id: 'hash',
    title: 'Hash',
    description: 'Calcule o SHA-256 de um texto e compare com a referência ao mudar um caractere.',
    prerequisites: [],
  },
  {
    id: 'block',
    title: 'Bloco',
    description: 'Edite os campos de um bloco e veja como eles determinam o hash do bloco.',
    prerequisites: ['hash'],
  },
  {
    id: 'chain',
    title: 'Cadeia',
    description: 'Altere os dados de um bloco e descubra qual ligação deixa de corresponder.',
    prerequisites: ['hash', 'block'],
  },
];

export const activity = {
  hash: {
    title: 'Funções hash',
    card: 'Copie um SHA-256, altere um caractere e compare os resultados.',
    detail: 'Uma função hash transforma texto em uma sequência de tamanho fixo. Neste experimento, você calcula e confere hashes de textos que pode editar.',
    goal: 'Preveja o que muda no hash quando você altera só um caractere.',
  },
  block: {
    title: 'Estrutura do bloco',
    card: 'Edite os campos de um bloco e observe como eles determinam seu hash.',
    detail: 'O hash do bloco é calculado a partir de seus campos. Veja como índice, dados, hash anterior e nonce são reunidos em uma representação com ordem fixa.',
    goal: 'Experimente mudar um campo por vez e observe quais valores dependem dele.',
  },
  chain: {
    title: 'Encadeamento',
    card: 'Adultere um bloco e descubra como a cadeia sinaliza o problema.',
    detail: 'Cada bloco carrega uma referência ao hash do bloco anterior. Altere os dados e observe onde surge a primeira incompatibilidade.',
    goal: 'Altere o primeiro bloco, identifique a ligação rompida e restaure a cadeia.',
  },
};

export const preQuestions = [
  {
    id: 'pre-hash-repeat',
    concept: 'hash',
    prompt: 'Você calcula o SHA-256 de “olá” duas vezes. O que acontece?',
    options: ['O resultado muda a cada tentativa.', 'O resultado é o mesmo nas duas tentativas.', 'O resultado muda se você esperar um pouco.'],
    correct: 1,
    explanation: 'SHA-256 é determinístico. A mesma entrada gera sempre o mesmo resultado.',
    review: 'Use “Copiar hash”, altere o texto e depois selecione “Usar texto copiado”. Clique em “Conferir hashes” para verificar se os resultados coincidem.',
  },
  {
    id: 'pre-hash-edit',
    concept: 'hash',
    prompt: 'Você troca “casa” por “caso”. O que espera ver no hash?',
    options: ['Um resultado que pode ter muitos caracteres diferentes.', 'Um resultado que sempre muda em apenas um caractere.', 'O mesmo resultado, pois as duas palavras têm o mesmo tamanho.'],
    correct: 0,
    explanation: 'Uma mudança de um caractere na entrada pode alterar muitos caracteres do hash. O comprimento do hash permanece igual.',
    review: 'Use “Copiar hash” e depois “Alterar um caractere”. Clique em “Conferir hashes” e observe quantas posições mudaram.',
  },
  {
    id: 'pre-block-fields',
    concept: 'block',
    prompt: 'Quais campos entram no cálculo do hash de um bloco deste laboratório?',
    options: ['Somente os dados.', 'Índice e dados.', 'Índice, dados, hash anterior e nonce.'],
    correct: 2,
    explanation: 'O simulador reúne os quatro campos sempre na mesma ordem e calcula o SHA-256 dessa representação.',
    review: 'No laboratório de bloco, veja como os quatro campos aparecem juntos no conteúdo usado para calcular o hash.',
  },
  {
    id: 'pre-block-nonce',
    concept: 'block',
    prompt: 'Você muda apenas o nonce de um bloco. O que acontece com o hash calculado?',
    options: ['O hash é recalculado porque o nonce faz parte da entrada.', 'O hash fica igual porque só os dados entram no cálculo.', 'O algoritmo muda automaticamente para outra função de hash.'],
    correct: 0,
    explanation: 'O nonce é um número que faz parte do conteúdo usado como entrada. Alterá-lo muda a entrada do SHA-256.',
    review: 'No laboratório de bloco, altere apenas o nonce e compare o hash antes e depois.',
  },
  {
    id: 'pre-chain-link',
    concept: 'chain',
    prompt: 'Que valor o segundo bloco guarda no campo “hash anterior”?',
    options: ['O hash do terceiro bloco.', 'O hash do primeiro bloco.', 'O próprio hash do segundo bloco.'],
    correct: 1,
    explanation: 'O segundo bloco referencia o primeiro ao guardar seu hash no campo “hash anterior”.',
    review: 'No laboratório de cadeia, compare o hash do primeiro bloco com o hash anterior guardado no segundo.',
  },
  {
    id: 'pre-chain-tamper',
    concept: 'chain',
    prompt: 'Você altera os dados do primeiro bloco e os outros campos ficam como estão. Qual ligação deixa de corresponder?',
    options: ['A ligação do segundo para o terceiro bloco.', 'As ligações são sempre atualizadas pelo cálculo do hash.', 'A ligação do primeiro para o segundo bloco.'],
    correct: 2,
    explanation: 'O primeiro bloco ganha um novo hash. O segundo ainda guarda o hash antigo do primeiro, então os valores deixam de corresponder.',
    review: 'Altere os dados do primeiro bloco no laboratório de cadeia e compare os dois valores da ligação.',
  },
];

export const postQuestions = [
  {
    id: 'post-hash-repeat',
    concept: 'hash',
    prompt: 'Duas pessoas calculam o SHA-256 da entrada “livro aberto”. O que podem esperar?',
    options: ['O resultado depende do computador.', 'O resultado depende da ordem em que calcularam.', 'As duas obtêm o mesmo resultado.'],
    correct: 2,
    explanation: 'A função produz o mesmo resultado sempre que recebe exatamente a mesma entrada.',
    review: 'Digite “livro aberto”, use “Copiar hash” e edite o texto. Selecione “Usar texto copiado” e clique em “Conferir hashes” para verificar se os valores coincidem.',
  },
  {
    id: 'post-hash-edit',
    concept: 'hash',
    prompt: 'O texto “lima” vira “limo”. Qual padrão você espera ao comparar os resultados?',
    options: ['Os hashes têm o mesmo comprimento e podem diferir em vários caracteres.', 'Os hashes diferem sempre em exatamente um caractere.', 'O hash do segundo texto fica mais longo.'],
    correct: 0,
    explanation: 'O SHA-256 sempre produz 256 bits. Uma pequena mudança no texto pode mudar grande parte do resultado.',
    review: 'Digite “lima”, use “Copiar hash” e troque a última letra por “o”. Use “Conferir hashes” e compare o comprimento dos resultados.',
  },
  {
    id: 'post-block-fields',
    concept: 'block',
    prompt: 'Que informações você precisa repetir para refazer o hash de um bloco no simulador?',
    options: ['Dados e hash anterior.', 'Os mesmos valores de índice, dados, hash anterior e nonce.', 'Dados e o horário em que o bloco foi criado.'],
    correct: 1,
    explanation: 'O simulador usa os quatro campos e uma representação fixa. Repetir os valores reproduz a mesma entrada do SHA-256.',
    review: 'Veja a representação do bloco no laboratório e identifique cada um dos quatro campos.',
  },
  {
    id: 'post-block-nonce',
    concept: 'block',
    prompt: 'Dois blocos têm o mesmo índice, dados e hash anterior, mas nonces diferentes. O que o SHA-256 recebe?',
    options: ['A mesma entrada, porque os dados são iguais.', 'A mesma entrada, porque o índice define todos os campos.', 'Entradas diferentes, porque o nonce faz parte da representação.'],
    correct: 2,
    explanation: 'O nonce também entra na representação do bloco. Valores diferentes de nonce fazem o SHA-256 receber entradas diferentes.',
    review: 'Mude só o nonce no laboratório de bloco e confira qual trecho da representação mudou.',
  },
  {
    id: 'post-chain-link',
    concept: 'chain',
    prompt: 'Como você confirma a ligação do terceiro bloco com o segundo?',
    options: ['O hash anterior do terceiro coincide com o hash atual do segundo.', 'O hash atual do terceiro coincide com o hash atual do primeiro.', 'Os dados do terceiro coincidem com os dados do segundo.'],
    correct: 0,
    explanation: 'Cada bloco após o primeiro tem um campo que guarda o hash de quem vem antes dele. A ligação confere quando esses valores coincidem.',
    review: 'No laboratório de cadeia, localize a referência do terceiro bloco e compare com o hash do segundo.',
  },
  {
    id: 'post-chain-tamper',
    concept: 'chain',
    prompt: 'Você edita os dados do segundo bloco e mantém as referências como estão. Qual comparação revela a mudança?',
    options: ['O hash anterior do segundo com o hash atual do primeiro.', 'O hash anterior do terceiro com o novo hash do segundo.', 'O índice do segundo com o índice do terceiro.'],
    correct: 1,
    explanation: 'O segundo passa a ter um novo hash, enquanto o terceiro mantém a referência antiga. A comparação entre os dois detecta a incompatibilidade.',
    review: 'Altere os dados do segundo bloco e confira a ligação apontada pelo simulador.',
  },
];

export const challenges = {
  hash: [
    {
      id: 'challenge-hash-space',
      concept: 'hash',
      prompt: 'O que você prevê ao adicionar um espaço entre duas palavras em um texto?',
      options: ['O hash muda porque o espaço também faz parte da entrada.', 'O hash fica igual porque espaços são descartados pelo SHA-256.', 'O hash ganha um caractere extra.'],
      correct: 0,
      explanation: 'Espaços fazem parte do texto entregue à função. Uma entrada diferente normalmente produz um hash diferente, com o mesmo comprimento.',
      review: 'Digite duas palavras separadas por um espaço e use “Copiar hash”. Insira outro espaço entre elas e clique em “Conferir hashes”.',
    },
    {
      id: 'challenge-hash-restore',
      concept: 'hash',
      prompt: 'Você edita um texto e depois recupera a versão inicial exatamente como estava. Qual hash aparece?',
      options: ['Um terceiro hash, pois houve duas edições.', 'O hash da versão editada.', 'O mesmo hash da versão inicial.'],
      correct: 2,
      explanation: 'O hash depende somente da entrada atual. Ao voltar ao texto inicial, você volta ao hash correspondente.',
      review: 'Use “Copiar hash” e “Alterar um caractere”. Depois, selecione “Usar texto copiado” e clique em “Conferir hashes” para verificar se os valores voltam a coincidir.',
    },
    {
      id: 'challenge-hash-length',
      concept: 'hash',
      prompt: 'Se a entrada for um parágrafo inteiro, quantos caracteres terá o SHA-256 exibido?',
      options: ['O mesmo número de caracteres do parágrafo.', '64 caracteres, como nos demais resultados mostrados.', 'Um número que cresce conforme o tamanho do texto.'],
      correct: 1,
      explanation: 'O SHA-256 sempre produz 256 bits. Na representação hexadecimal usada no laboratório, cada caractere representa 4 bits, resultando em 64 caracteres.',
      review: 'Use “Copiar hash”, digite uma frase mais longa e clique em “Conferir hashes”. Compare o comprimento dos resultados.',
    },
  ],
  block: [
    {
      id: 'challenge-block-edit',
      concept: 'block',
      prompt: 'Você mantém os dados de um bloco e troca apenas o índice. Que mudança deve observar?',
      options: ['A entrada do SHA-256 continua igual.', 'O campo de dados muda para combinar com o índice.', 'A representação do bloco e o hash calculado mudam.'],
      correct: 2,
      explanation: 'O índice faz parte da representação do bloco. Um índice diferente altera a entrada do SHA-256 e muda seu resultado neste experimento.',
      review: 'No laboratório de bloco, altere só o índice e observe a representação junto com o hash.',
    },
    {
      id: 'challenge-block-previous',
      concept: 'block',
      prompt: 'Por que editar o campo “hash anterior” também muda o hash do bloco que você está vendo?',
      options: ['O campo faz parte da entrada usada para calcular o hash deste bloco.', 'O SHA-256 só funciona quando todos os blocos têm o mesmo hash.', 'O hash deste bloco copia diretamente o valor do campo “hash anterior”.'],
      correct: 0,
      explanation: 'O hash anterior é um dos quatro campos usados para formar a entrada. O hash calculado reúne o efeito de todos eles.',
      review: 'Altere um caractere do hash anterior e compare o hash do bloco antes e depois.',
    },
    {
      id: 'challenge-block-serialization',
      concept: 'block',
      prompt: 'Para que o simulador reúne os campos sempre na mesma ordem antes de calcular o hash?',
      options: ['Para que o índice tenha o mesmo valor em todos os blocos.', 'Para que os mesmos valores formem a mesma entrada para o SHA-256.', 'Para que o SHA-256 ordene as letras dos dados.'],
      correct: 1,
      explanation: 'A função calcula o hash de uma sequência concreta. Uma representação fixa faz com que os mesmos campos produzam a mesma sequência.',
      review: 'Confira a ordem dos campos na representação e observe como uma edição muda só o trecho correspondente.',
    },
  ],
  chain: [
    {
      id: 'challenge-chain-first-link',
      concept: 'chain',
      prompt: 'Ao alterar o primeiro bloco, o indicador de ligação do segundo acusa uma incompatibilidade. O que ele detectou?',
      options: ['O segundo ainda guarda o hash que o primeiro tinha antes da edição.', 'O segundo perdeu todos os dados armazenados.', 'O segundo foi excluído da cadeia.'],
      correct: 0,
      explanation: 'O hash recalculado do primeiro bloco difere do valor guardado no segundo. A comparação mostra a quebra na ligação.',
      review: 'Edite o primeiro bloco e compare o hash atual com a referência armazenada no segundo.',
    },
    {
      id: 'challenge-chain-consequence',
      concept: 'chain',
      prompt: 'A ligação entre os blocos 1 e 2 quebrou, mas a ligação entre os blocos 2 e 3 ainda confere. Como está a cadeia?',
      options: ['Toda a cadeia está válida porque a última ligação confere.', 'É preciso que todas as ligações confiram para a cadeia inteira ser válida.', 'O bloco 3 passa a apontar para o bloco 1.'],
      correct: 1,
      explanation: 'A validação percorre a cadeia. Uma ligação quebrada basta para tornar o conjunto inconsistente, mesmo se outras ligações ainda coincidirem.',
      review: 'Edite o primeiro bloco e observe o indicador da cadeia inteira junto dos indicadores de cada ligação.',
    },
    {
      id: 'challenge-chain-last',
      concept: 'chain',
      prompt: 'Você altera somente os dados do último bloco. Com as referências mantidas, o que acontece com as ligações entre os três blocos?',
      options: ['A primeira ligação quebra porque os hashes se alteram para trás.', 'A última ligação quebra porque o próprio hash do último bloco mudou.', 'As ligações continuam conferindo porque nenhum bloco posterior referencia o último.'],
      correct: 2,
      explanation: 'O último bloco ganha um novo hash. Como ele ainda aponta corretamente para o segundo, as ligações entre esses três blocos continuam válidas. Para detectar a mudança no último bloco, seria preciso ter um registro confiável do hash anterior à edição.',
      review: 'Altere o último bloco e compare o hash que mudou com os valores que as ligações verificam.',
    },
  ],
};

export const perceptionItems = [
  { id: 'clarity', label: 'As explicações foram claras.' },
  { id: 'ease', label: 'Foi fácil usar o laboratório.' },
  { id: 'usefulness', label: 'Os experimentos ajudaram a entender os conceitos.' },
  { id: 'confidence', label: 'Sinto confiança para explicar como os blocos se ligam.' },
];

export async function loadCurriculum() {
  try {
    const response = await fetch('/api/curriculum');
    if (!response.ok) return false;
    const data = await response.json();

    if (Array.isArray(data.concepts) && data.concepts.length) {
      concepts.splice(0, concepts.length, ...data.concepts);
    }
    if (data.activity) {
      Object.assign(activity, data.activity);
    }
    if (Array.isArray(data.preQuestions) && data.preQuestions.length) {
      preQuestions.splice(0, preQuestions.length, ...data.preQuestions);
    }
    if (Array.isArray(data.postQuestions) && data.postQuestions.length) {
      postQuestions.splice(0, postQuestions.length, ...data.postQuestions);
    }
    if (data.challenges) {
      Object.assign(challenges, data.challenges);
    }
    if (Array.isArray(data.perceptionItems) && data.perceptionItems.length) {
      perceptionItems.splice(0, perceptionItems.length, ...data.perceptionItems);
    }
    return true;
  } catch {
    return false;
  }
}

export function scoreQuestions(questions, answers) {
  const correct = questions.reduce((count, question, index) => {
    let answer = answers[question.id];
    if (Array.isArray(answers)) answer = answers[index];
    if (answers instanceof Map) answer = answers.get(question.id);
    return count + Number(answer === question.correct);
  }, 0);
  const total = questions.length;
  const percent = total ? Math.round((correct * 100) / total) : 0;
  return { correct, total, percent };
}

function getRecentPerformance(conceptId, evidence) {
  const seen = new Set();
  let correct = 0;
  for (let index = evidence.length - 1; index >= 0 && seen.size < 5; index -= 1) {
    const answer = evidence[index];
    if (answer.concept !== conceptId || seen.has(answer.id)) continue;
    seen.add(answer.id);
    if (answer.correct) correct += 1;
  }
  return { count: seen.size, percent: seen.size ? Math.round((correct * 100) / seen.size) : null };
}

function meetsAdvanceRule({ count, percent }) {
  return count >= 3 && percent >= 80;
}

export function recommend(conceptId, evidence) {
  const index = concepts.findIndex(({ id }) => id === conceptId);
  const concept = concepts[index];
  const stats = getRecentPerformance(conceptId, evidence);
  const { count, percent } = stats;
  const recommendation = { target: conceptId, ...stats };

  if (count === 0) {
    return {
      ...recommendation,
      action: 'practice',
      reason: `Experimente a atividade de ${concept.title} e responda a um desafio para receber uma recomendação.`,
    };
  }
  if (percent < 50) {
    return {
      ...recommendation,
      action: 'review',
      reason: `Você acertou ${percent}% das respostas recentes em ${concept.title}. Reveja o experimento e observe o que muda.`,
    };
  }
  if (percent < 80) {
    return {
      ...recommendation,
      action: 'practice',
      reason: `Você acertou ${percent}% das respostas recentes em ${concept.title}. Use novos dados no experimento e tente outro desafio.`,
    };
  }
  if (!meetsAdvanceRule(stats)) {
    const items = count === 1 ? '1 questão recente' : `${count} questões recentes`;
    return {
      ...recommendation,
      action: 'practice',
      reason: `Você teve ${percent}% de acerto em ${items}. Responda a pelo menos três questões diferentes para receber uma sugestão de avanço.`,
    };
  }

  const missingId = concept.prerequisites.find((id) => !meetsAdvanceRule(getRecentPerformance(id, evidence)));
  if (missingId) {
    const prerequisite = concepts.find(({ id }) => id === missingId);
    return {
      ...recommendation,
      action: 'review',
      target: missingId,
      reason: `Você teve ${percent}% de acerto em ${concept.title}. Revise ${prerequisite.title}, um pré-requisito que precisa de 80% de acerto em pelo menos três questões recentes diferentes.`,
    };
  }

  const next = concepts[index + 1];
  const destination = next ? `Você pode seguir para ${next.title}.` : 'Você pode seguir para o teste final.';
  return {
    ...recommendation,
    action: 'advance',
    target: next?.id ?? conceptId,
    reason: `Você teve ${percent}% de acerto em ${count} questões recentes. ${destination}`,
  };
}
