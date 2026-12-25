import { Position, STARTFEN, fen960, newPosition } from '../src/engine/chess.js';
let fails = 0;
function t(name, fen, depths, v = {}) {
  const pos = Position.fromFen(fen, v);
  for (const [d, exp] of depths) {
    const t0 = Date.now(), n = pos.perft(d);
    const ok = n === exp; if (!ok) fails++;
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${name} d${d}: ${n}${ok ? '' : ' expected ' + exp} (${Date.now() - t0}ms)`);
    if (pos.toFen().split(' ')[0] !== fen.split(' ')[0]) { console.log('  board corrupted after perft!'); fails++; }
  }
}
t('startpos', STARTFEN, [[1, 20], [2, 400], [3, 8902], [4, 197281]]);
t('kiwipete', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [[1, 48], [2, 2039], [3, 97862]]);
t('pos3', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [[1, 14], [2, 191], [3, 2812], [4, 43238], [5, 674624]]);
t('pos4', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [[1, 6], [2, 264], [3, 9467], [4, 422333]]);
t('pos5', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [[1, 44], [2, 1486], [3, 62379]]);
t('pos6', 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', [[1, 46], [2, 2079], [3, 89890]]);
t('960-a', 'bqnb1rkr/pp3ppp/3ppn2/2p5/5P2/P2P4/NPP1P1PP/BQ1BNRKR w HFhf - 2 9', [[1, 21], [2, 528], [3, 12189], [4, 326672]]);
t('960-b', '2nnrbkr/p1qppppp/8/1ppb4/6PP/3PP3/PPP2P2/BQNNRBKR w HEhe - 1 9', [[1, 21], [2, 807], [3, 18002]]);
t('960-c', 'b1q1rrkb/pppppppp/3nn3/8/P7/1PPP4/4PPPP/BQNNRKRB w GE - 1 9', [[1, 20], [2, 479], [3, 10471]]);
// atomic known perft (lichess atomic start): 20, 400, 8902, 197326
t('atomic', STARTFEN, [[1, 20], [2, 400], [3, 8902], [4, 197326]], { atomic: true });
// round-trip + hash consistency
{
  const pos = Position.fromFen(STARTFEN); let bad = 0;
  const walk = (d) => { if (!d) return; for (const m of pos.legalMoves()) { const h = [pos.h1, pos.h2, pos.toFen()]; pos.make(m); const a = pos.h1, b = pos.h2; pos.rehash(); if (a !== pos.h1 || b !== pos.h2) bad++; walk(d - 1); pos.unmake(); if (h[0] !== pos.h1 || h[1] !== pos.h2 || h[2] !== pos.toFen()) bad++; } };
  walk(3); console.log(bad ? 'FAIL hash/unmake mismatches ' + bad : 'OK   hash+unmake consistency'); if (bad) fails++;
}
// 960 generator sanity: all 960 positions parse with 20 legal moves or more and valid castling rights
{ let bad = 0; for (let i = 0; i < 960; i++) { const p = Position.fromFen(fen960(i)); if (p.castle !== 15 || p.legalMoves().length < 18) bad++; } console.log(bad ? 'FAIL fen960 ' + bad : 'OK   fen960 x960'); if (bad) fails++; }
// status tests
{
  const m1 = Position.fromFen('7k/6Q1/6K1/8/8/8/8/8 b - - 0 1'); console.log(JSON.stringify(m1.status()) === '{"over":true,"winner":0,"reason":"checkmate"}' ? 'OK   mate' : 'FAIL mate ' + JSON.stringify(m1.status()));
  const s1 = Position.fromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'); console.log(s1.status().reason === 'stalemate' ? 'OK   stalemate' : 'FAIL stalemate');
  const k = newPosition('koth', '8/8/8/3K4/8/8/8/k7 b - - 0 1'); console.log(k.pos.status().winner === 0 ? 'OK   koth' : 'FAIL koth');
}
console.log(fails ? `\n${fails} FAILURES` : '\nALL ENGINE TESTS PASSED');
process.exit(fails ? 1 : 0);
