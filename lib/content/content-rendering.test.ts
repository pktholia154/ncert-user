import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseRichBlocks,
  parseRichInline,
  renderKatexToHtml,
} from './math-markdown';
import { sanitizeInlineSvg } from './sanitize-svg';
import { compilePlotExpression, sampleCurveToSvgPath } from './plot-evaluator';
import { parseMermaidFlowchart } from './mermaid-fallback';
import {
  decodeFirestoreDoc,
  normalizeFirestoreBlocks,
} from '../data/firestore-reader';

test('decodeFirestoreDoc immediately unwraps __fsNestedArray 2D arrays on fetch', () => {
  const doc = decodeFirestoreDoc({
    name: 'projects/ncert-plus/databases/(default)/documents/chapters/ch_test',
    fields: {
      contentBlocks: {
        arrayValue: {
          values: [
            {
              mapValue: {
                fields: {
                  type: { stringValue: 'table' },
                  title: { stringValue: 'Elements' },
                  headers: {
                    arrayValue: {
                      values: [
                        {
                          mapValue: {
                            fields: {
                              __fsNestedArray: { booleanValue: true },
                              items: {
                                arrayValue: {
                                  values: [
                                    { stringValue: 'Element' },
                                    { stringValue: 'Symbol' },
                                  ],
                                },
                              },
                            },
                          },
                        },
                      ],
                    },
                  },
                  rows: {
                    arrayValue: {
                      values: [
                        {
                          mapValue: {
                            fields: {
                              __fsNestedArray: { booleanValue: true },
                              items: {
                                arrayValue: {
                                  values: [
                                    { stringValue: 'Sodium' },
                                    { stringValue: '$\\ce{Na}$' },
                                  ],
                                },
                              },
                            },
                          },
                        },
                      ],
                    },
                  },
                },
              },
            },
          ],
        },
      },
    },
  });

  const rawBlocks = doc.contentBlocks as Array<Record<string, unknown>>;
  assert.deepEqual(rawBlocks[0].headers, [['Element', 'Symbol']]);
  assert.deepEqual(rawBlocks[0].rows, [['Sodium', '$\\ce{Na}$']]);
});

test('renderKatexToHtml supports mhchem \\ce{...}, HTML+MathML output, and non-throwing errors', () => {
  const chem = renderKatexToHtml('\\ce{H2SO4 + 2NaOH -> Na2SO4 + 2H2O}', false);
  assert.ok(chem.includes('<math'));
  assert.ok(chem.includes('katex-html'));
  assert.equal(chem.includes('katex-error'), false);

  const aligned = renderKatexToHtml(
    '\\begin{aligned}\nA &= \\frac{\\theta}{360} \\times \\pi r^2 \\\\\nl &= \\frac{\\theta}{360} \\times 2\\pi r\n\\end{aligned}',
    true,
  );
  assert.ok(aligned.includes('katex-display'));
  assert.equal(aligned.includes('katex-error'), false);

  // Non-throwing on malformed TeX
  const broken = renderKatexToHtml('\\frac{1}{', false);
  assert.ok(broken.length > 0);
});

test('parseRichBlocks tokenizes math BEFORE Markdown and hoists multiline $$...$$ blocks', () => {
  const input =
    'Given **radius** $r_1 * r_2 = x_0^2$ and ~~old~~ *value* `a_b * c`:\n\n$$\n\\begin{aligned}\n\\text{Area} &= \\frac{\\theta}{360} \\times \\pi r^2 \\\\\n\\text{Arc} &= \\frac{\\theta}{360} \\times 2\\pi r\n\\end{aligned}\n$$\n\nNext **bold $y_1 * y_2$** line.\nSecond line.';

  const blocks = parseRichBlocks(input);
  assert.equal(blocks.length, 3);
  assert.equal(blocks[0].type, 'paragraph');
  assert.equal(blocks[1].type, 'displayMath');
  assert.equal(blocks[2].type, 'paragraph');

  if (blocks[0].type === 'paragraph') {
    const mathNode = blocks[0].children.find((n) => n.type === 'inlineMath');
    assert.ok(mathNode && mathNode.type === 'inlineMath');
    // Subscripts and `*` inside math remain completely untouched by Markdown
    assert.equal(mathNode.latex, 'r_1 * r_2 = x_0^2');
    assert.ok(blocks[0].children.some((n) => n.type === 'strong'));
    assert.ok(blocks[0].children.some((n) => n.type === 'del'));
    assert.ok(blocks[0].children.some((n) => n.type === 'em'));
    assert.ok(blocks[0].children.some((n) => n.type === 'code' && n.value === 'a_b * c'));
  }

  if (blocks[1].type === 'displayMath') {
    assert.ok(blocks[1].latex.includes('\\begin{aligned}'));
  }

  if (blocks[2].type === 'paragraph') {
    const strongNode = blocks[2].children.find((n) => n.type === 'strong');
    assert.ok(strongNode && strongNode.type === 'strong');
    // Bold spanning inline math preserves math inside strong
    assert.ok(
      strongNode.children.some(
        (c) => c.type === 'inlineMath' && c.latex === 'y_1 * y_2',
      ),
    );
    assert.ok(blocks[2].children.some((n) => n.type === 'lineBreak'));
  }
});

test('parseRichInline handles chemistry mhchem equations and flow labels cleanly', () => {
  const nodes = parseRichInline('Full Circle ($360^\\circ$) with **Copper sulfate** ($\\ce{CuSO4}$)');
  const mathNodes = nodes.filter((n) => n.type === 'inlineMath');
  assert.equal(mathNodes.length, 2);
  assert.equal(mathNodes[0].type === 'inlineMath' && mathNodes[0].latex, '360^\\circ');
  assert.equal(mathNodes[1].type === 'inlineMath' && mathNodes[1].latex, '\\ce{CuSO4}');
});

test('sanitizeInlineSvg strips scripts, event handlers, foreignObject, and external URLs while keeping diagrams', () => {
  const dirty =
    '<svg viewBox="0 0 100 60" onload="alert(1)"><script>alert(2)</script><foreignObject><div>xss</div></foreignObject><polygon points="50,5 90,55 10,55" fill="url(https://evil.example/x)" stroke="#0f172a" onclick="bad()"/><circle cx="50" cy="30" r="10" fill="#bae6fd"/></svg>';
  const res = sanitizeInlineSvg(dirty);
  assert.ok(res);
  assert.equal(res.width, 100);
  assert.equal(res.height, 60);
  assert.equal(res.markup.includes('<script'), false);
  assert.equal(res.markup.includes('onload'), false);
  assert.equal(res.markup.includes('onclick'), false);
  assert.equal(res.markup.includes('foreignObject'), false);
  assert.equal(res.markup.includes('evil.example'), false);
  assert.ok(res.markup.includes('<polygon'));
  assert.ok(res.markup.includes('<circle'));
});

test('compilePlotExpression evaluates pure math safely without eval and rejects code injection', () => {
  const quad = compilePlotExpression('x^2 - 4');
  assert.ok(quad);
  assert.equal(quad(2), 0);
  assert.equal(quad(-3), 5);

  const trig = compilePlotExpression('2sin(x) + exp(-x)');
  assert.ok(trig);
  assert.ok(Math.abs(trig(0) - 1) < 1e-9);

  const sampled = sampleCurveToSvgPath(
    quad,
    [-5, 5],
    [-5, 10],
    { x: 50, y: 20, width: 500, height: 260 },
    100,
  );
  assert.ok(sampled.pathD.startsWith('M '));
  assert.ok(sampled.validPoints > 50);

  // Reject unsafe identifiers / code
  assert.equal(compilePlotExpression('process.exit(1)'), null);
  assert.equal(compilePlotExpression('alert(1)'), null);
});

test('parseMermaidFlowchart parses chained edges and quoted edge labels accurately', () => {
  const chained = parseMermaidFlowchart(
    'flowchart LR\n  A["Sun"] --> B["Plants"] --> C["Herbivores"]',
  );
  assert.equal(chained.nodes.get('A'), 'Sun');
  assert.equal(chained.nodes.get('B'), 'Plants');
  assert.equal(chained.nodes.get('C'), 'Herbivores');
  assert.equal(chained.edges.length, 2);
  assert.equal(chained.layers.length, 3);

  const labeled = parseMermaidFlowchart(
    'flowchart TD\n  A["Start"] --> B{"Target Region?"}\n  B -->|"Boundary Curve"| C["Arc Length"]\n  B -->|"Bounded by Radii"| D["Sector Area"]',
  );
  assert.equal(labeled.nodes.get('B'), 'Target Region?');
  assert.equal(labeled.edges[1].label, 'Boundary Curve');
  assert.equal(labeled.edges[2].label, 'Bounded by Radii');
});

test('normalizeFirestoreBlocks dispatches all 13 schema block types cleanly', () => {
  const blocks = normalizeFirestoreBlocks(
    [
      { type: 'heading', level: 4, text: 'Subheading' },
      { type: 'para', text: 'Area is $\\pi r^2$.' },
      { type: 'list', ordered: true, items: ['Step $1$'] },
      { type: 'leadin_list', ordered: false, items: [{ leadin: '**Force** ($F$)', text: '$F=ma$' }] },
      { type: 'callout', variant: 'theorem', title: 'Pythagoras', text: '$a^2+b^2=c^2$' },
      { type: 'callout', variant: 'example', title: 'Worked Example', text: 'Solve $x=2$.' },
      { type: 'flow', title: 'Steps', steps: [{ label: 'Init ($t=0$)', detail: 'Start', condition: '$v=0$' }] },
      { type: 'table', title: 'Elements', headers: [['Element', 'Symbol']], rows: [['Sodium', '$\\ce{Na}$']] },
      { type: 'chart', title: 'Velocity', chartType: 'area', xAxisKey: 't', xLabel: 'Time', yLabel: 'v', series: [{ key: 'v', label: 'v' }], data: [{ t: 0, v: 0 }, { t: 2, v: 10 }] },
      { type: 'plot', title: 'Parabola', xDomain: [-5, 5], yDomain: [-5, 10], expressions: [{ fn: 'x^2 - 4', label: 'y = x^2 - 4' }] },
      { type: 'svg', title: 'Triangle', data: '<svg viewBox="0 0 100 60"><polygon points="50,5 90,55 10,55"/></svg>' },
      { type: 'smiles', title: 'Acetic Acid', data: 'CC(=O)O' },
      { type: 'mermaid', title: 'Food Chain', data: 'flowchart LR\n  A["Sun"] --> B["Plants"]' },
      { type: 'html5', title: 'Widget', height: 240, data: '<div>Interactive</div>' },
    ],
    'all13',
  );

  assert.equal(blocks.length, 14);
  assert.deepEqual(
    blocks.map((b) => b.type),
    [
      'heading',
      'paragraph',
      'list',
      'leadinList',
      'callout',
      'callout',
      'flow',
      'comparisonTable',
      'chart',
      'plot',
      'inlineSvg',
      'smiles',
      'mermaid',
      'html5',
    ],
  );
  assert.equal(blocks[0].type === 'heading' && blocks[0].level, 4);
  assert.equal(blocks[4].type === 'callout' && blocks[4].variant, 'theorem');
  assert.equal(blocks[5].type === 'callout' && blocks[5].variant, 'example');
  assert.equal(blocks[8].type === 'chart' && blocks[8].chartType, 'area');
  assert.equal(blocks[13].type === 'html5' && blocks[13].height, 240);
});
