const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const SENHA = 'diamante'; // troque aqui a sua senha
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const PRANKS = ['tremer','girar','patos','fantasma','msg'];

async function redis(...cmd) {
  const r = await fetch(URL_, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}
const save = (k, v) => redis('SET', k, JSON.stringify(v), 'EX', 86400);

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const fail = (s, erro) => res.status(s).json({ erro });
  if (!URL_ || !TOKEN) return fail(500, 'Falta conectar o banco Redis na Vercel.');
  if (req.method !== 'POST') return fail(405, 'Use POST.');
  const { sala, id, acao, fen, v, senha, tipo, alvo, texto } = req.body || {};
  if (!/^[a-z0-9]{3,12}$/.test(sala || '') || typeof id !== 'string') return fail(400, 'Sala inválida.');
  const gk = 'jogo:' + sala, pk = 'troll:' + sala;
  try {
    const [g, p] = await redis('MGET', gk, pk);
    const jogo = g ? JSON.parse(g) : { fen: START, v: 0, hist: [], w: null, b: null };
    let troll = p ? JSON.parse(p) : null;
    const cor = () => jogo.w === id ? 'w' : jogo.b === id ? 'b' : null;

    if (acao === 'entrar' && !cor()) {
      if (!jogo.w) jogo.w = id; else if (!jogo.b) jogo.b = id;
      if (cor()) await save(gk, jogo);
    } else if (acao === 'mover') {
      if (cor() !== jogo.fen.split(' ')[1] || v !== jogo.v || typeof fen !== 'string' || fen.length > 100) return fail(409, 'Jogada recusada.');
      jogo.hist = [...jogo.hist, jogo.fen].slice(-200);
      jogo.fen = fen; jogo.v++;
      await save(gk, jogo);
    } else if (acao === 'nova' && cor()) {
      Object.assign(jogo, { fen: START, hist: [], v: jogo.v + 1 });
      await save(gk, jogo);
    } else if (acao && acao.startsWith('admin')) {
      if (senha !== SENHA) return fail(403, 'Senha errada.');
      if (acao === 'admin-troll' && PRANKS.includes(tipo)) {
        troll = { n: Date.now(), tipo, alvo, texto: String(texto || '').slice(0, 80) };
        await redis('SET', pk, JSON.stringify(troll), 'EX', 15);
      }
      if (acao === 'admin-voltar' && jogo.hist.length) {
        jogo.fen = jogo.hist.pop(); jogo.v++;
        await save(gk, jogo);
      }
      if (acao === 'admin-soltar') { jogo.w = jogo.b = null; await save(gk, jogo); }
    }
    res.json({ fen: jogo.fen, v: jogo.v, cor: cor(), cheio: !!(jogo.w && jogo.b), troll });
  } catch (e) {
    fail(500, 'Erro no banco. Confira o Redis.');
  }
};
