export async function POST(request: Request) {
  const { text } = (await request.json()) as { text?: string };
  if (!text) return Response.json({ error: "text required" }, { status: 400 });

  const res = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: {
      authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ model: "gpt-4o-mini-tts", voice: "alloy", input: text }),
  });
  if (!res.ok) {
    return Response.json({ error: `tts failed: ${res.status}` }, { status: 502 });
  }
  return new Response(res.body, { headers: { "content-type": "audio/mpeg" } });
}
