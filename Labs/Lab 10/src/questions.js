const questions = [
  {
    id: "workspace",
    prompt: "Which type of workspace would help today?",
    type: "choice",
    options: ["quiet", "collaborative"],
    required: true,
  },
  {
    id: "visit-length",
    prompt: "How many minutes do you plan to stay?",
    type: "choice",
    options: [30, 60, 90],
    required: true,
  },
  {
    id: "needs-outlet",
    prompt: "Do you need access to a power outlet?",
    type: "boolean",
    required: true,
  },
];

export async function loadQuestions() {
  return questions.map((question) => ({
    ...question,
    options: question.options ? [...question.options] : undefined,
  }));
}
