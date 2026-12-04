export async function requestGroq(system, context, { env, fetcher = fetch, tokens = 1000 }) {
  const response = await fetcher("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + env.GROQ_API_KEY.trim(),
    },
    body: JSON.stringify({
      model: env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b",
      messages: [
        { role: "system", content: system },
        { role: "user", content: JSON.stringify(context) },
      ],
      response_format: { type: "json_object" },
      max_completion_tokens: tokens,
    }),
  });
  if (!response.ok) throw Error("Groq unavailable");
  const body = await response.json();
  return JSON.parse(body.choices?.[0]?.message?.content || "null");
}
