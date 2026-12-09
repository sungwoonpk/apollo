import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { openDb } from '../db/connection';
import { migrate } from '../db/migrate';
import { createRepos } from '../db/repos/index';
import { createRealEmbedder, FakeEmbedder, type Embedder } from './embedder';
import { createRecall } from './recall';

/**
 * G1/G4 with the real MiniLM model: does a question find the note that means
 * the same, when they share no words? The model files are a gitignored build
 * artifact (`pnpm --filter @apollo/desktop fetch-models`), so this skips without them.
 */
const modelDir = join(__dirname, '..', '..', '..', 'resources', 'models');
const haveModel = existsSync(join(modelDir, 'minilm', 'onnx', 'model_quantized.onnx'));

const NOTES: Record<string, string> = {
  dentist: 'Dentist appointment Thursday at 3pm, bring the insurance card',
  groceries: 'Grocery list: milk, eggs, spinach, rice',
  budget: 'Q3 budget review: marketing overspent by 12 percent',
  drone: 'Startup idea: drone delivery for rural pharmacies',
  lisbon: 'Trip to Lisbon in May: book flights, reserve the hostel',
  book: 'Book recommendation from Sam: The Overstory, about trees',
  gym: 'Gym routine: squats Monday, deadlift Wednesday, run Friday',
  pasta: 'Pasta recipe: garlic, olive oil, chili flakes, parmesan',
  passport: 'Passport expires in November, renew at the post office',
  priya: '1:1 with Priya: discuss promotion timeline and on-call rotation',
  car: 'Car service due: oil change and tire rotation at 60k miles',
  gift: "Gift ideas for mom's birthday: scarf, tea set, photo album",
};

// Each question avoids the note's own words.
const QUESTIONS: Array<[string, string]> = [
  ['teeth cleaning visit', 'dentist'],
  ['what do I need to buy at the supermarket', 'groceries'],
  ['spending problems last quarter', 'budget'],
  ['business concept for flying package shipping', 'drone'],
  ['vacation planning for Portugal', 'lisbon'],
  ['novel about forests that someone suggested', 'book'],
  ['my workout schedule', 'gym'],
  ['how to cook spaghetti with garlic', 'pasta'],
  ['travel document renewal', 'passport'],
  ['career growth chat with my coworker', 'priya'],
  ['vehicle maintenance', 'car'],
  ['present for my mother', 'gift'],
];

async function topOnes(embedder: Embedder): Promise<string[]> {
  const repos = createRepos((() => { const db = openDb(':memory:'); migrate(db); return db; })());
  const noteByRef = new Map<string, string>();
  for (const [key, text] of Object.entries(NOTES)) {
    const note = repos.notes.save({ content: text });
    noteByRef.set(note.id, key);
    const [chunk] = repos.chunks.replaceForRef('note', note.id, [text], { ts: 0 });
    const [vec] = await embedder.embed([text]);
    repos.chunks.setEmbedding(chunk!.id, vec!);
  }
  const recall = createRecall({ chunks: repos.chunks, repos, embedder, now: () => 0 });
  const out: string[] = [];
  for (const [question] of QUESTIONS) {
    const [first] = await recall.search({ query: question, limit: 1 });
    out.push(first ? (noteByRef.get(first.refId) ?? '?') : '(none)');
  }
  return out;
}

describe.skipIf(!haveModel)('recall with the real embedding model', () => {
  it('puts the note that means the same first, though no words are shared', async () => {
    const found = await topOnes(createRealEmbedder({ modelDir }));
    const wrong = QUESTIONS.filter(([, want], i) => found[i] !== want).map(([q], i) => `${q} -> ${found[QUESTIONS.findIndex(([x]) => x === q)]}`);
    expect(wrong, `missed: ${wrong.join('; ')}`).toEqual([]);
    expect(found).toEqual(QUESTIONS.map(([, want]) => want));
  }, 120_000);

  it('is what separates the real model from the stand-in', async () => {
    // The stand-in hashes text, so sharing no words means a chance result.
    const fake = await topOnes(new FakeEmbedder());
    const right = QUESTIONS.filter(([, want], i) => fake[i] === want).length;
    expect(right).toBeLessThan(QUESTIONS.length / 2);
  });
});
