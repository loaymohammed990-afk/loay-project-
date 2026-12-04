import { apiBase } from "./portfolio";
import { requestJson, ApiError } from "../../apps/admin/src/errors";
export async function sendContact(data: {
  name: string;
  email: string;
  message: string;
  locale: string;
  website: string;
}) {
  const result = await requestJson(`${apiBase}/public/contact`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!result?.received) throw new ApiError("INVALID_RESPONSE");
}
