export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    const { installMockApi } = await import("./mock-api");
    installMockApi();
    res = await fetch(url, {
      ...init,
      headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
    });
  } catch {
    throw new Error("Нет сети");
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Ошибка запроса");
  return data as T;
}
