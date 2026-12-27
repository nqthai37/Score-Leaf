import catalog from "./catalog.json";

type Prompt = (typeof catalog.prompts)[number];
const reason =
  /\b(because|since|so that|allows?|helps?|saves?|means|makes?|reason|as a result|therefore|so|due to|reduces?|improves?|easier|faster|cheaper|convenient|efficient)\b/i;
const example =
  /\b(for example|for instance|such as|last (week|year|month)|at my|in my|once|when I|yesterday|\d+)\b/i;
const position =
  /\b(i|we|should|would|believe|prefer|better|agree|disagree|favor|recommend|yes|no|rather|more important|more useful)\b/i;
const date =
  /\b(?:replac\w*|ship\w*|deliver\w*|send\w*|new lamp|correct item|will arrive)\b[^.!?]{0,90}\b(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|tomorrow|today|next week|within \d+ days?|by the \d+|\d+ business days?|\d{1,2}\/\d{1,2})\b/i;
type Check = [RegExp, string];
const tasks: Record<string, Check[]> = {
  "email-1": [
    [/sorry|apologi|regret/i, "Apologize for the mistake."],
    [
      /return|send .*back|ship .*back|pick.?up/i,
      "Explain how to return the lamp.",
    ],
    [
      /replac|new lamp|correct (lamp|item)|another lamp/i,
      "Offer a replacement.",
    ],
    [date, "Give a delivery date."],
  ],
  "email-2": [
    [/shift|swap|switch|cover/i, "Answer the shift request."],
    [
      /available|free|busy|can|cannot|can’t|able|working/i,
      "Explain your availability.",
    ],
    [
      /let me know|confirm|ask|please|manager|contact|call/i,
      "Propose a next step.",
    ],
  ],
  "email-3": [
    [
      /turn|walk|take|left|right|station|street|road|exit/i,
      "Describe the route.",
    ],
    [/\d|noon|morning|afternoon/i, "State an arrival time."],
    [
      /check.?in|reception|front desk|security|register|sign in/i,
      "Explain check-in.",
    ],
  ],
  "email-4": [
    [
      /impact|affect|delay|schedule|production|unable|cannot|disrupt/i,
      "Explain the impact.",
    ],
    [/when|date|how soon|timeline|estimate/i, "Request a new date."],
    [
      /instead|alternative|partial|express|another|split|expedite/i,
      "Suggest an alternative.",
    ],
  ],
  "email-5": [
    [/starts?|begins?|schedule|first|\d|morning/i, "Give the schedule."],
    [/bring|carry|need|prepare/i, "List what to bring."],
    [/help|contact|questions|assist|reach out|ask/i, "Offer help."],
  ],
  "question-1": [
    [
      /bus|train|walk|driv|taxi|bike|cycl|motor|car\b|metro|subway|foot|scooter|tram|rail|transport|remote|home/i,
      "Name your usual transport.",
    ],
    [reason, "Explain why you choose it."],
  ],
  "question-2": [
    [
      /laptop|notebook|paper|\bpen\b|agenda|notes|computer|phone|report|tablet|document|pencil|folder|calendar|planner|coffee|water|nothing/i,
      "Name what you take to a meeting.",
    ],
  ],
  "question-3": [
    [
      /restaurant|cafe|cafeteria|canteen|home|desk|office|park|outside|kitchen|room|shop|nearby/i,
      "Say where you eat.",
    ],
    [reason, "Explain your choice."],
  ],
  "question-4": [
    [
      /chang|add|introduc|need|improv|should|would|better|more|new/i,
      "Describe a workplace change.",
    ],
    [reason, "Explain its benefit."],
  ],
  "question-5": [
    [
      /plan|list|calendar|priorit|schedule|organize|first|task|time block/i,
      "Explain your planning method.",
    ],
    [example, "Give a specific example."],
  ],
};
const topics: Record<string, RegExp> = {
  "essay-1":
    /four.day|4.day|work.?week|shorter week|working days|three.day weekend/i,
  "essay-2": /mentor|classroom|train|coach|onboarding/i,
  "essay-3": /transit|transport|parking|buses|rail|subway|trains/i,
  "essay-4": /speciali|department|rotation|experience|different roles/i,
  "essay-5": /repair|replac|equipment|machine|fixing/i,
  "opinion-1": /team|meet|in person|face.to.face|weekly/i,
  "opinion-2": /salary|pay|commut|travel|income|wage/i,
  "opinion-3": /language|class|english|course|tuition/i,
  "opinion-4": /feedback|customer|sales|figure|reviews/i,
  "opinion-5": /learn|alone|colleague|together|coworker|skill/i,
};

export function scoreResponse(prompt: Prompt, text: string) {
  const spoken = prompt.skill === "speaking";
  const short = prompt.kind === "question";
  const email = prompt.kind === "email";
  const clean = text.trim().replace(/\s+/g, " ");
  const words = clean.toLowerCase().match(/[a-z]+(?:['’][a-z]+)*/g) ?? [];
  const distinct = new Set(words).size;
  const minimum = short ? 3 : spoken ? 8 : 10;
  if (distinct < minimum || words.length > 1500)
    throw Error(
      "Use at least " +
        minimum +
        " different English words and no more than 1,500 words.",
    );
  const normalize = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
  if (normalize(prompt.prompt).includes(normalize(clean)))
    throw Error("Answer in your own words instead of repeating the prompt.");
  const checks: Check[] = tasks[prompt.id] ?? [
    [topics[prompt.id], "Address the topic directly."],
    [position, "State your position."],
    [reason, "Explain why you hold this view."],
    [example, "Add a specific example."],
  ];
  const missing = checks.filter(([pattern]) => !pattern.test(clean));
  const relevant = email
    ? missing.length < checks.length
    : !missing.includes(checks[0]);
  const target = short
    ? prompt.seconds === 15
      ? 8
      : 16
    : spoken
      ? 35
      : email
        ? 40
        : 110;
  const repeated =
    /\b([a-z]+(?: [a-z]+){0,3})\s+\1\s+\1\b/i.test(clean) ||
    distinct / words.length < 0.18;
  const hasClause =
    /\b(?:i|you|we|they|he|she|it|this|that|is|are|was|were|be|can|have|has|will|would|should|do|does|did|please|must|could|helps?|makes?|saves?|allows?|offers?|provides?)\b/i.test(
      clean,
    );
  const limited =
    repeated || !relevant || words.length < target / 2 || !hasClause;
  const sentences = clean.split(/[.!?]+/).filter((s) => s.trim()).length;
  const linked =
    reason.test(clean) ||
    /\b(and|but|also|first|then|next|although|however|finally|for example|in addition)\b/i.test(
      clean,
    );
  const polite =
    /\b(dear|hi|hello|please|thanks?|thank you|regards|sincerely)\b/i.test(
      clean,
    );
  const issues = [
    ...(!hasClause
      ? [[/.+/, "Try a complete sentence with a subject and a verb."]]
      : []),
    [
      /\b(i is|i are|they is|we is|you is|he are|she are|it are|he don't|she don't|i has)\b/i,
      "Check subject–verb agreement.",
    ],
    [
      /\b(can|should|must|will|would) to\b/i,
      "Use the base verb directly after a modal.",
    ],
    [/\b(a|an|the|to|is|of) \1\b/i, "Remove repeated function words."],
    ...(!spoken
      ? [[/^[a-z]|[^.!?]["']?$/, "Check capitalization and final punctuation."]]
      : []),
  ] as Check[];
  const errors = issues.filter(([pattern]) => pattern.test(clean));
  const organization = short
    ? linked || checks.length === 1
      ? 4
      : 2
    : email
      ? Number(polite) +
        Number(sentences >= 2) +
        Number(sentences >= 3) +
        Number(linked || /\n/.test(text))
      : Number(linked) +
        Number(example.test(clean)) +
        Number(spoken ? words.length >= target : sentences >= 3) +
        Number(
          spoken ? reason.test(clean) : /\n|in conclusion|overall/i.test(text),
        );
  const variety = Math.min(4, Math.round((4 * distinct) / (target * 0.7)));
  const scores = [
    relevant ? Math.round(4 * (1 - missing.length / checks.length)) : 0,
    organization,
    Math.max(0, 4 - errors.length),
    variety,
  ];
  const notes = [
    missing.map((c) => c[1]).join(" ") || "All task cues were detected.",
    organization === 4
      ? "Clear structure cues detected."
      : email
        ? "Use a polite opening and separate each action."
        : "Link ideas with a reason or an example.",
    errors.map((c) => c[1]).join(" ") ||
      "No issues found in the limited grammar checks.",
    distinct +
      " distinct words. " +
      (variety < 4
        ? "Use more specific vocabulary."
        : "Keep the wording precise."),
  ];
  const cap = limited ? (relevant ? 2 : 1) : 4;
  const criteria = catalog.rubric[
    prompt.kind as keyof typeof catalog.rubric
  ].map(([label, weight], i) => ({
    label: String(label),
    weight: Number(weight),
    points: Math.min(scores[i], cap),
    note: notes[i],
  }));
  return {
    criteria,
    cap,
    total: Math.round(
      criteria.reduce((sum, c) => sum + (c.weight * c.points) / 4, 0),
    ),
    words: words.length,
    tip: repeated
      ? "Avoid repeated phrases."
      : !relevant
        ? "The response may be off topic."
        : !hasClause
          ? "Try using complete sentences."
          : words.length < target / 2
            ? "Develop your answer with a specific detail."
            : "",
  };
}

export function inspectAudio(samples: Float32Array) {
  const frame = 320;
  let active = 0;
  for (let i = 0; i + frame <= samples.length; i += frame) {
    let sum = 0;
    for (let j = i; j < i + frame; j++) sum += samples[j] ** 2;
    if (sum / frame > 0.00001) active++;
  }
  if (active < 25)
    throw Error(
      "Too little audible speech. Check your microphone and record again.",
    );
  return samples.length / 16000;
}
