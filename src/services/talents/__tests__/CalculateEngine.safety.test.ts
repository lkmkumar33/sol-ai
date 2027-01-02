import {CalculateEngine} from '../CalculateEngine';

const engine = new CalculateEngine();

it.each(['x = 5', 'f(x) = x*x'])('rejects %s', async expression => {
  expect((await engine.execute({expression})).type).toBe('error');
});

it('still compares, and clamps an out-of-range precision', async () => {
  expect((await engine.execute({expression: '1 == 1'})).type).toBe('text');
  const result = await engine.execute({expression: '10/4', precision: 0.5});
  expect(result.summary).toBe('10/4 = 2.5');
});
