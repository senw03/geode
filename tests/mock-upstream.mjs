// 테스트 전용 가짜 잇플 프록시. 실제 식당 데이터가 아니다(이름에 '테스트' 표기).
// MODE=ok|empty|fail  PORT=9099
import { createServer } from 'node:http';
const MODE = process.env.MODE || 'ok';
createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (!u.pathname.startsWith('/v1/bccard-eatpl/search')) { res.writeHead(404); return res.end(); }
  if (MODE === 'fail') { res.writeHead(502, { 'Content-Type': 'application/json' }); return res.end('{"error":"upstream_error"}'); }
  const rows = MODE === 'empty' ? [] : [
    { merNm: '테스트식당C', merUrl: 'https://web.paybooc.ai/test/c', merTpbuzNm: '한식', ccgSaleRnk: 30, address: '테스트 주소 3', srtTime: '1100', endTime: '2130' },
    { merNm: '테스트식당A', merUrl: 'https://web.paybooc.ai/test/a', merTpbuzNm: '한식', ccgSaleRnk: 5, address: '테스트 주소 1' },
    { merNm: '<img src=x onerror=alert(1)>', merUrl: 'https://web.paybooc.ai/test/x', ccgSaleRnk: 50 },
    { merNm: '링크불량식당', merUrl: 'https://evil.example/a', ccgSaleRnk: 1 },
    { merNm: '테스트식당B', merUrl: 'https://web.paybooc.ai/test/b', ccgSaleRnk: 12 }
  ];
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ query: Object.fromEntries(u.searchParams), results: rows }));
}).listen(Number(process.env.PORT) || 9099);
