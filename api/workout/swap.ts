import { formatApiError, parseBody, runWorkoutSwap, type ApiReq, type ApiRes } from "../_coachShared";

export default async function handler(req: ApiReq, res: ApiRes) {
  if (req.method === "OPTIONS") {
    res.status(200).end?.();
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  try {
    const result = await runWorkoutSwap(parseBody(req.body));
    res.status(result.status).json(result.payload);
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
}
