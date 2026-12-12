export const SENTENCES = [
  "the quick brown fox jumps over the lazy dog near the river bank",
  "typing fast is a skill that grows with steady daily practice",
  "a calm mind and steady fingers win more races than raw speed",
  "the little red car hummed along the coastal road at dawn",
  "practice makes perfect when every keystroke lands clean and true",
  "the night market glowed with lanterns above the crowded stalls",
  "good racers read the road ahead and plan every single move",
  "she practiced the piano every morning before the sun came up",
  "the old lighthouse stood tall above the waves and the rocks",
  "every mistake is a lesson if you slow down and learn from it",
  "the team built a small boat from timber and rope and hope",
  "fresh bread and hot coffee start the day better than any alarm",
  "the mountain trail was steep but the view from the top repaid it all",
  "honest work done well needs no shortcuts and no excuses at all",
  "the valley wind carried the sound of church bells across the fields",
  "learning to type blindfolded takes patience weeks and quiet focus",
  "the garden gate creaked open to reveal rows of blooming roses",
  "a steady rhythm beats a frantic burst when the road is long",
  "the mechanic checked the tires the oil and the brakes before dawn",
  "children laughed as the kite dipped and rose above the wide beach",
  "the library smelled of paper dust and warm afternoon light",
  "river water ran cold and clear over smooth round stones below",
  "the champion smiled and thanked the crowd before the final lap",
  "slow is smooth and smooth is fast said the old racing coach",
];

const RANGES = { short: [120, 180], medium: [280, 340], long: [480, 560] };

export function pickText(length, rng = Math.random) {
  const [lo, hi] = RANGES[length] || RANGES.medium;
  const pool = SENTENCES.map((s, i) => ({ s, k: rng() + i * 1e-9 })).sort((a, b) => a.k - b.k).map(x => x.s);
  let text = "";
  let i = 0;
  while (text.length < lo) {
    const next = pool[i++ % pool.length];
    text = text ? text + " " + next : next;
  }
  if (text.length > hi) {
    const sp = text.slice(0, hi).lastIndexOf(" ");
    if (sp >= lo) text = text.slice(0, sp);
  }
  return text.trim();
}
