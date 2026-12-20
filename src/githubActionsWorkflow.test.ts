import fs from 'fs';
import path from 'path';

const workflow = fs.readFileSync(
  path.join(process.cwd(), '.github/workflows/test.yml'),
  'utf8',
);

function actionMajors(action: string): number[] {
  const escaped = action.replace('/', '\\/');
  const re = new RegExp(`uses:\\s*${escaped}@v(\\d+)`, 'g');
  return [...workflow.matchAll(re)].map((match) => Number(match[1]));
}

describe('.github/workflows/test.yml', () => {
  it('pins checkout and setup-node to Node 24 action majors in both jobs', () => {
    const checkout = actionMajors('actions/checkout');
    const setupNode = actionMajors('actions/setup-node');

    expect(checkout).toHaveLength(2);
    expect(setupNode).toHaveLength(2);
    checkout.forEach((major) => {
      expect(major).toBeGreaterThanOrEqual(5);
    });
    setupNode.forEach((major) => {
      expect(major).toBeGreaterThanOrEqual(5);
    });
  });

  it('keeps the app runtime on Node 20', () => {
    const versions = [...workflow.matchAll(/node-version:\s*(\d+)/g)].map(
      (match) => match[1],
    );
    expect(versions).toEqual(['20', '20']);
  });
});
